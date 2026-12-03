// 로그인 상태(세션)와 팀 스페이스 선택. 새로고침해도 남도록 브라우저(localStorage)에 저장합니다.
// 목업 모드에서는 아무 이메일 · 비밀번호로나 들어갈 수 있고, 서버가 붙으면 api.auth.* 가 진짜 인증을 합니다.
import { useSyncExternalStore } from 'react'
import { api } from '@/api'
import { setAuthToken, setUnauthorizedHandler } from '@/api/http'
import { notifySpaceChange, readJSON, removeKey, writeJSON } from '@/api/storage'
import { pull } from '@/api/sync'
import { isMock } from '@/api/config'
import { ME, WORKSPACES, type RoleId } from './mock'

/* ───────── 타입 ───────── */

export interface User {
  id: string
  name: string
  email: string
  role: RoleId
}
export interface Session {
  /** Authorization: Bearer <token> 으로 보내는 값 (쿠키 세션 서버라면 빈 글자여도 됨) */
  token: string
  user: User
}
export interface Workspace {
  id: string
  name: string
}

interface State {
  session: Session | null
  workspaces: Workspace[]
  workspaceId: string
}

/* ───────── 저장 ───────── */

const SESSION_KEY = 'oreum:session:v1'
const WORKSPACE_KEY = 'oreum:workspace:v1'
/** 목업 모드에서 직접 만든 프로젝트(스페이스) 목록 — 서버가 붙으면 서버가 가져요 */
const CUSTOM_SPACES_KEY = 'oreum:workspaces:v1'
/** 목업 모드에서 지운 기본 프로젝트(WORKSPACES) id — 기본 목록은 코드에 있어서 "숨김"으로 기억해요 */
const HIDDEN_SPACES_KEY = 'oreum:workspaces-hidden:v1'

function loadHiddenSpaces(): string[] {
  const list = readJSON(HIDDEN_SPACES_KEY)
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []
}

function loadCustomSpaces(): Workspace[] {
  const list = readJSON(CUSTOM_SPACES_KEY)
  return Array.isArray(list) ? list.filter((w): w is Workspace => !!w && typeof w.id === 'string' && typeof w.name === 'string') : []
}

function loadSession(): Session | null {
  const s = readJSON(SESSION_KEY) as Partial<Session> | null
  const u = s?.user
  // 저장된 값이 이상하면 로그아웃 상태로
  if (!s || typeof s.token !== 'string' || !u || typeof u.name !== 'string' || !(u.role === 'design' || u.role === 'front' || u.role === 'back')) return null
  return { token: s.token, user: { id: String(u.id ?? ''), name: u.name, email: String(u.email ?? ''), role: u.role } }
}

function loadWorkspaceId() {
  const id = readJSON(WORKSPACE_KEY)
  return typeof id === 'string' ? id : WORKSPACES[0].id
}

function loadSpaces(): Workspace[] {
  const hidden = new Set(loadHiddenSpaces())
  return [...WORKSPACES, ...loadCustomSpaces()].filter((w) => !hidden.has(w.id))
}

let state: State = { session: loadSession(), workspaces: loadSpaces(), workspaceId: loadWorkspaceId() }
setAuthToken(state.session?.token ?? null)

const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function set(next: Partial<State>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

function setSession(session: Session | null) {
  setAuthToken(session?.token ?? null)
  if (session) writeJSON(SESSION_KEY, session)
  else removeKey(SESSION_KEY)
  set({ session })
}

/* ───────── 읽기 ───────── */

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, () => state.session)
}

/** 화면 밖(이벤트 처리 · 저장소)에서 지금 값 읽기 */
export const getSession = () => state.session
export const subscribeSession = subscribe

/** 글을 남길 때 쓰는 "나". 로그인 전이면 예시 사용자 */
export function getAuthor(): { name: string; role: RoleId } {
  return state.session?.user ?? ME
}

/** 지금 팀 스페이스와 고를 수 있는 목록 */
export function useWorkspace(): { current: Workspace; list: Workspace[] } {
  const s = useSyncExternalStore(subscribe, () => state)
  return { current: s.workspaces.find((w) => w.id === s.workspaceId) ?? s.workspaces[0] ?? WORKSPACES[0], list: s.workspaces }
}

/* ───────── 바꾸기 ───────── */

/** 이메일 로그인. 실패하면 ApiError 를 던져요 (화면에서 문구로 보여 줌) */
export async function signIn(email: string, password: string) {
  setSession(await api.auth.login({ email, password }))
}

/** 회원 가입 → 바로 로그인 (서버 POST /auth/register). 실패하면 ApiError (이미 있는 이메일 · 약한 비밀번호 등) */
export async function signUp(name: string, email: string, password: string) {
  setSession(await api.auth.register({ name, email, password }))
}

/** 구글 로그인 (서버 POST /auth/google { credential }). credential = 구글 로그인 창이 준 ID 토큰. 목업에서는 없이 예시 사용자로 들어가요 */
export async function signInWithGoogle(credential?: string) {
  setSession(await api.auth.loginWithGoogle(credential ? { credential } : {}))
}

export function signOut() {
  if (!state.session) return
  // 서버에 알리는 건 실패해도 괜찮음 — 이 브라우저에서는 바로 로그아웃
  void api.auth.logout().catch(() => undefined)
  setSession(null)
}

/** 보여 줄 팀 스페이스 바꾸기 — 스페이스마다 데이터가 따로예요 (목업: api/storage 의 spaceKey · 서버: 스페이스별 API) */
export function selectWorkspace(id: string): boolean {
  if (!state.workspaces.some((w) => w.id === id)) return false
  if (id === state.workspaceId) return true
  // 서버는 "가장 최근에 들어간 원정대"를 지금 원정대로 봐요 — 고르는 API 가 생기기 전까지는 바꿀 수 없어요
  if (!isMock) return false
  writeJSON(WORKSPACE_KEY, id)
  set({ workspaceId: id })
  // 스페이스 = 프로젝트: 일정 · 카드 · 방 · 알림 · 접근성 검사를 그 스페이스 것으로 다시 읽어요
  notifySpaceChange()
  return true
}

/** http 모드: 원정 목록 = 내 원정대(GET /projects), 지금 원정 = 서버의 current (projectStore 가 불러서 넣어 줘요) */
export function setServerProjects(list: Workspace[], currentId: string | undefined) {
  // 이 브라우저에서 지운 원정은 빼고 보여요 (서버에 지우기 API 가 없을 때도 목록에서 사라지게)
  const hidden = new Set(loadHiddenSpaces())
  const shown = list.filter((w) => !hidden.has(w.id))
  const current = currentId && !hidden.has(currentId) ? currentId : shown[0]?.id
  set({ workspaces: shown, workspaceId: current ?? state.workspaceId })
}

/** 이름을 비웠을 때 붙일 이름: "새 프로젝트 1", "새 프로젝트 2" … (이미 있는 번호는 건너뜀) */
export function nextProjectName() {
  const taken = new Set(state.workspaces.map((w) => w.name))
  let n = 1
  while (taken.has(`새 프로젝트 ${n}`)) n++
  return `새 프로젝트 ${n}`
}

/** 새 프로젝트 만들기 → 그 프로젝트로 바꿔요 (새 프로젝트라 시작하기부터). 이름이 비면 nextProjectName() */
export function createWorkspace(name = ''): Workspace {
  const label = name.trim() || nextProjectName()
  const space: Workspace = { id: `p-${Date.now().toString(36)}`, name: label }
  const custom = [...loadCustomSpaces(), space]
  writeJSON(CUSTOM_SPACES_KEY, custom)
  set({ workspaces: [...state.workspaces, space] })
  selectWorkspace(space.id)
  return space
}

/** 프로젝트(스페이스) 지우기. 마지막 하나는 못 지워요.
 *  - 목업: 목록에서 빼고 그 스페이스에 저장한 일정 · 카드 · 방 대화 등("키@id")도 지워요
 *  - 서버: DELETE /projects/:id 를 부르고, 실패해도 이 브라우저 목록에서는 빼요 (숨김으로 기억)
 *  지우는 게 지금 프로젝트면 남은 첫 프로젝트로 바꿔요. 결과: 바꾼 프로젝트 (안 바뀌었으면 null) */
export async function deleteWorkspace(id: string): Promise<Workspace | null> {
  const target = state.workspaces.find((w) => w.id === id)
  if (!target) return null
  const rest = state.workspaces.filter((w) => w.id !== id)
  if (rest.length === 0) throw new Error('마지막 원정은 지울 수 없어요')
  const wasCurrent = id === state.workspaceId || !state.workspaces.some((w) => w.id === state.workspaceId)
  const next = wasCurrent ? rest[0] : null

  if (!isMock) {
    // 서버에 지우기를 부탁하되, 서버가 아직 못 지워도(API 없음 등) 이 브라우저에서는 목록에서 빼요
    await api.projects.remove(id).catch(() => undefined)
    writeJSON(HIDDEN_SPACES_KEY, [...new Set([...loadHiddenSpaces(), id])])
    // 지금 원정대 · 목록은 부른 쪽이 data/hydrate 의 hydrateAll 로 다시 받아요
    set({ workspaces: rest, workspaceId: next?.id ?? state.workspaceId })
    return next
  }

  // 목업: 바꿀 프로젝트로 먼저 옮기고 (저장 키가 새 스페이스를 가리키게) 지워요
  if (next) {
    writeJSON(WORKSPACE_KEY, next.id)
  }
  if (WORKSPACES.some((w) => w.id === id)) writeJSON(HIDDEN_SPACES_KEY, [...new Set([...loadHiddenSpaces(), id])])
  else writeJSON(CUSTOM_SPACES_KEY, loadCustomSpaces().filter((w) => w.id !== id))
  try {
    const suffix = `@${id}`
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith('oreum:') && k.endsWith(suffix)) keys.push(k)
    }
    keys.forEach(removeKey)
  } catch {
    /* 저장소를 못 쓰면 목록에서만 빠져요 */
  }
  set({ workspaces: rest, workspaceId: next?.id ?? state.workspaceId })
  if (next) notifySpaceChange()
  return next
}

// 토큰이 만료되면(401) 로그아웃 → 라우터가 로그인 화면으로 보냄
setUnauthorizedHandler(() => setSession(null))

/* ───────── 서버에서 불러오기 (http 모드) ───────── */

export function hydrateSession() {
  return Promise.all([
    pull('내 정보 불러오기', () => api.auth.me(), (user) => {
      if (state.session) setSession({ ...state.session, user })
    }),
    // 원정 목록은 팀 스페이스가 아니라 원정대(/projects)로 채워요 — 프론트에서 "원정" 하나 = 원정대 하나 (projectStore.hydrateProject)
  ])
}
