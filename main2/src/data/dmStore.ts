// 개인 메시지(1:1). 프로젝트(스페이스)와 상관없이 사람끼리 주고받아요 — 그래서 스페이스별 키가 아니라 하나의 키.
//  - 보낸 곳(space)은 기록해 둬서 "어느 원정에서 보냈는지" 표시
//  - 읽음: 상대마다 마지막으로 본 때(ts)를 저장 → 안 읽은 개수
// 서버가 붙으면 /messages API 로 바뀌어요.
import { useSyncExternalStore } from 'react'
import { isMock } from '@/api/config'
import { currentSpace, readJSON, writeJSON } from '@/api/storage'
import { getAuthor } from './sessionStore'

export interface DirectMessage {
  id: string
  from: string
  to: string
  text: string
  ts: number
  /** 보낸 원정(스페이스) id */
  space: string
}

const DM_KEY = 'oreum:dm:v1'
const READ_KEY = 'oreum:dm-read:v1'

/** 처음 값: 예시 팀원들과 나눈 몇 마디 (나 = 지금 로그인한 사람) */
function seed(me: string): DirectMessage[] {
  const now = Date.now()
  const min = 60_000
  const m = (i: number, from: string, to: string, text: string, ago: number, space = 'a11y-team'): DirectMessage => ({ id: `dm-seed-${i}`, from, to, text, ts: now - ago * min, space })
  return [
    m(1, '이민준', me, '로그인 화면 v2 버튼 높이 48 맞죠? 구현 전에 한 번만 확인 부탁드려요!', 26 * 60),
    m(2, me, '이민준', '네 48 맞아요. 포커스 테두리는 2px로 가 주세요 🙏', 25 * 60),
    m(3, '이민준', me, '확인했어요. 오늘 저녁에 PR 올릴게요', 25 * 60 - 10),
    m(4, '정하윤', me, '로그인 API 토큰 문제 때문에 하루 늦어질 것 같아요. 화면은 목업으로 먼저 봐 주실 수 있을까요?', 3 * 60),
    m(5, '최지우', me, '메인 화면 구현 검토 요청 드렸어요. 시간 되실 때 봐 주세요', 40),
    m(6, '박서연', me, '마이페이지 시안 아이콘 세트 제가 마무리할게요', 15, 'campus-app'),
  ]
}

interface State {
  list: DirectMessage[]
  read: Record<string, number>
}

function load(): State {
  const raw = readJSON(DM_KEY)
  const list = Array.isArray(raw)
    ? raw.filter((d: Partial<DirectMessage> | null): d is DirectMessage => !!d && typeof d.id === 'string' && typeof d.from === 'string' && typeof d.to === 'string' && typeof d.text === 'string' && typeof d.ts === 'number')
    : isMock
      ? seed(getAuthor().name)
      : [] // 서버 모드에서는 예시 대화를 넣지 않아요 (개인 메시지 API 가 생기기 전까지 이 브라우저에만 저장)
  const r = readJSON(READ_KEY)
  return { list, read: r && typeof r === 'object' && !Array.isArray(r) ? (r as Record<string, number>) : {} }
}

let state = load()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
function set(next: Partial<State>) {
  state = { ...state, ...next }
  if (next.list) writeJSON(DM_KEY, state.list)
  if (next.read) writeJSON(READ_KEY, state.read)
  listeners.forEach((l) => l())
}

export function useDMs(): State {
  return useSyncExternalStore(subscribe, () => state)
}

/** 나와 그 사람 사이 메시지 (오래된 것 → 최근) */
export function threadWith(list: readonly DirectMessage[], me: string, peer: string) {
  return list.filter((d) => (d.from === me && d.to === peer) || (d.from === peer && d.to === me)).sort((a, b) => a.ts - b.ts)
}

const unreadIn = (thread: readonly DirectMessage[], me: string, readAt = 0) => thread.filter((d) => d.to === me && d.ts > readAt).length

export interface Conversation {
  peer: string
  last: DirectMessage
  unread: number
}

/** 대화 목록 (최근 대화 먼저) */
export function conversations(s: State, me: string): Conversation[] {
  const peers = new Set<string>()
  for (const d of s.list) {
    if (d.from === me) peers.add(d.to)
    else if (d.to === me) peers.add(d.from)
  }
  return [...peers]
    .map((peer) => {
      const t = threadWith(s.list, me, peer)
      return { peer, last: t[t.length - 1], unread: unreadIn(t, me, s.read[peer]) }
    })
    .sort((a, b) => b.last.ts - a.last.ts)
}

/** 안 읽은 메시지 수 (내 메뉴 배지) */
export function useUnreadDMs() {
  const s = useDMs()
  const me = getAuthor().name
  return conversations(s, me).reduce((n, c) => n + c.unread, 0)
}

export function unreadFrom(s: State, me: string, peer: string) {
  return unreadIn(threadWith(s.list, me, peer), me, s.read[peer])
}

export function sendDM(to: string, text: string) {
  const body = text.trim()
  if (!body) return
  const me = getAuthor().name
  const ts = Date.now()
  set({ list: [...state.list, { id: `dm-${ts.toString(36)}`, from: me, to, text: body, ts, space: currentSpace() }], read: { ...state.read, [to]: ts } })
}

export function markThreadRead(peer: string) {
  const me = getAuthor().name
  const last = threadWith(state.list, me, peer).filter((d) => d.to === me).pop()
  if (!last || (state.read[peer] ?? 0) >= last.ts) return
  set({ read: { ...state.read, [peer]: last.ts } })
}

/** '방금' · '12분 전' · '3시간 전' · '11/20' */
export function dmWhen(ts: number, now = Date.now()) {
  const min = Math.floor((now - ts) / 60_000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 서버 모드 안내 — 백엔드에 개인 메시지 API 가 없어 이 브라우저에만 저장돼요 (상대에게 전달 안 됨) */
export const DM_LOCAL_NOTE = isMock ? '' : '임시 기능 · 이 브라우저에만 저장돼요. 아직 상대에게 전달되지 않아요.'
