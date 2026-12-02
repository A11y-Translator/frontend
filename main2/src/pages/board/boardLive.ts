// 메인보드를 "지금 스페이스(= 프로젝트)" 데이터로 채우는 계산들.
//  - 방 카드: AI 요약 · 최근 자료 · 마지막 메시지를 그 스페이스의 넘겨주기 카드와 방 대화에서 만들어요
//  - 팀원: 스페이스 멤버 + 카드에 나오는 사람 → 사람마다 맡은 일 · 확인할 일 · 막힘
// 스페이스를 바꾸면 각 저장소가 새 값을 읽으니, 여기 결과도 그대로 바뀌어요.
import { SPACE_MEMBERS } from '@/data/mock'
import { blockedDays, dueState, isOpen, type HandoffCard } from '@/data/requestStore'
import type { RoomMessage } from '@/data/roomStore'
import { ROOM_CARDS, type RoomCardData } from './boardData'
import { roleInfo, type TeamRoleId } from '@/data/roles'

/** 피그마 예시 글자를 빈칸 채우기로 쓰는 스페이스 */
const FIGMA_SPACE = 'a11y-team'

const ROLE_ORDER: TeamRoleId[] = ['design', 'front', 'back']
/** 기본 역할 먼저, 추가한 역할은 뒤에 */
const order = (r: TeamRoleId) => (ROLE_ORDER.includes(r) ? ROLE_ORDER.indexOf(r) : ROLE_ORDER.length)

/* ───────── 방 카드 ───────── */

export interface LiveRoomCard {
  role: TeamRoleId
  newMessages: number
  aiSummary: string
  latestLink: { kind: string; title: string } | null
  lastMessage: { title: string; when: string; lines: string[] } | null
}

/** '방금' · '12분 전' · '3시간 전' · '11/20' */
function ago(ts: number, now = Date.now()) {
  const min = Math.floor((now - ts) / 60_000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 이 역할이 만드는(보내는) 카드로 한 줄 요약: 막힘 → 오늘 마감 → 전달 완료 → 진행 중 → 받은 요청 */
function summarize(role: TeamRoleId, cards: readonly HandoffCard[]) {
  const mine = cards.filter((c) => c.fromRole === role)
  const phrase = (c: HandoffCard): [number, string] | null => {
    if (!isOpen(c)) return null
    if (c.blocked) return [0, `${c.title} ${blockedDays(c)}일째 막힘`]
    const due = dueState(c)
    if (due === 'overdue') return [1, `${c.title} 마감 지남`]
    if (due === 'today' && c.status !== 'delivered') return [2, `${c.title} 오늘 마감 예정`]
    if (c.status === 'delivered') return [3, `${c.title} 전달 완료 · 확인 대기`]
    if (c.status === 'accepted') return [4, `${c.title} 진행 중`]
    return [5, `${c.title} 요청 받음`]
  }
  const lines = mine
    .map(phrase)
    .filter((x): x is [number, string] => x !== null)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 2)
    .map((x) => x[1])
  if (lines.length > 0) return lines.join(' · ')
  return mine.length > 0 ? '주고받은 일을 모두 확인까지 끝냈어요' : '아직 주고받는 일이 없어요'
}

/** 'Figma  로그인 화면 v2' → { kind: 'Figma', title: '로그인 화면 v2' } (넘겨주기 카드 링크 글자 모양) */
function linkOf(text: string) {
  const [kind, ...rest] = text.split(/\s{2,}/)
  return rest.length > 0 ? { kind, title: rest.join(' ') } : { kind: '링크', title: text }
}

export function liveRoomCard(role: TeamRoleId, space: string, cards: readonly HandoffCard[], messages: readonly RoomMessage[]): LiveRoomCard {
  const seed: RoomCardData | undefined = space === FIGMA_SPACE ? ROOM_CARDS.find((c) => c.role === role) : undefined
  // 최근 자료: 이 역할이 보낸 카드 중 링크가 있는 가장 최근 것 (목록 뒤쪽이 최근)
  const withLink = [...cards].reverse().find((c) => c.fromRole === role && c.links.length > 0)
  // 마지막 메시지: 이 방에 쓴 가장 최근 메시지
  const last = [...messages].filter((m) => m.room === role).sort((a, b) => b.ts - a.ts)[0]
  return {
    role,
    newMessages: seed?.newMessages ?? 0,
    aiSummary: summarize(role, cards),
    latestLink: withLink ? linkOf(withLink.links[0]) : (seed?.latestLink ?? null),
    lastMessage: last ? { title: last.author, when: ago(last.ts), lines: [last.text] } : (seed?.lastMessage ?? null),
  }
}

/* ───────── 팀원 ───────── */

export type MemberState = 'blocked' | 'confirm' | 'doing' | 'free'

export interface MemberStatus {
  name: string
  role: TeamRoleId
  me: boolean
  /** 내가 만들어 보낼 일 (아직 전달 전) */
  doing: HandoffCard[]
  /** 받은 결과물 — 내가 확인해야 끝나요 */
  toConfirm: HandoffCard[]
  blocked: HandoffCard[]
  state: MemberState
  /** 눌렀을 때 갈 곳: 막힌 카드 → 확인할 카드 → 그 사람의 방 */
  path: string
}

export function memberStatuses(space: string, cards: readonly HandoffCard[], me: { name: string; role: TeamRoleId } | null): MemberStatus[] {
  const people = new Map<string, TeamRoleId>()
  for (const p of SPACE_MEMBERS[space] ?? []) people.set(p.name, p.role)
  if (me && !people.has(me.name)) people.set(me.name, me.role)
  for (const c of cards) {
    if (!people.has(c.maker)) people.set(c.maker, c.fromRole)
    if (!people.has(c.requester)) people.set(c.requester, c.toRole)
  }
  return [...people.entries()]
    .map(([name, role]) => {
      const open = cards.filter(isOpen)
      const doing = open.filter((c) => c.maker === name && c.status !== 'delivered')
      const toConfirm = open.filter((c) => c.requester === name && c.status === 'delivered')
      const blocked = doing.filter((c) => c.blocked)
      const state: MemberState = blocked.length ? 'blocked' : toConfirm.length ? 'confirm' : doing.length ? 'doing' : 'free'
      const first = blocked[0] ?? toConfirm[0]
      return { name, role, me: name === me?.name, doing, toConfirm, blocked, state, path: first ? `/requests/${first.id}` : roleInfo(role).path }
    })
    .sort((a, b) => Number(b.me) - Number(a.me) || order(a.role) - order(b.role) || a.name.localeCompare(b.name, 'ko'))
}
