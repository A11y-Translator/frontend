// 바로 전에 보던 Oreum 화면 기억하기 — 웹 접근성 검사 결과의 "‹ 이전 화면" 버튼이 여기로 돌아가요.
//  - AppLayout 이 화면이 바뀔 때마다 rememberPage() 를 불러요 (검사 화면 /a11y 자체는 기억하지 않아요)
//  - 새로고침해도 남도록 이 탭의 sessionStorage 에도 둬요
//  - 버튼 글자는 화면 이름을 짧게 (pageName) — 길어지지 않게 "요청 상세"처럼 화면 종류만 써요

const KEY = 'oreum:last-page'
const SKIP = /^\/a11y(\/|$)/
const FALLBACK = '/board'

let last: string | null = (() => {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
})()

export function rememberPage(path: string) {
  if (SKIP.test(path)) return
  last = path
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    /* 저장소를 못 쓰면 이번 방문 동안만 기억 */
  }
}

/** 바로 전에 보던 화면 주소 (없으면 메인보드) */
export const lastPage = () => last ?? FALLBACK

/* ───────── 뒤로 가기: 브라우저 기록에서 바로 전 화면 ─────────
 * 라우터는 기록마다 번호(history.state.idx)를 붙여요. 번호 → 주소를 적어 두면 "바로 전 화면"을 알 수 있어요.
 * 앱 안에서 넘어온 화면이면 진짜 뒤로(navigate(-1)) — 알림 목록 → 요청 상세 → ‹ 하면 알림 목록으로.
 * 주소를 직접 열었거나 새 탭이면 전 화면이 없으니, 각 화면이 정한 기본 자리(fallback)로 가요. */
const HISTORY_KEY = 'oreum:history'
let trail: Record<number, string> = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? '{}') as Record<number, string>
  } catch {
    return {}
  }
})()

const historyIdx = (): number => {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx
  return typeof idx === 'number' ? idx : 0
}

/** AppLayout 이 화면이 바뀔 때마다 불러요 */
export function rememberHistory(path: string) {
  const idx = historyIdx()
  // 새 기록이 생기면 그 뒤 번호(앞으로 가기 기록)는 버려요
  const next: Record<number, string> = {}
  for (const [k, v] of Object.entries(trail)) if (Number(k) < idx) next[Number(k)] = v
  next[idx] = path
  trail = next
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(trail))
  } catch {
    /* 이번 방문 동안만 */
  }
}

/** 앱 안에서 바로 전에 보던 화면 (없으면 null) */
export function previousPage(): string | null {
  const idx = historyIdx()
  return idx > 0 ? (trail[idx - 1] ?? null) : null
}

/** 화면 주소 → 짧은 이름 (버튼 글자) */
export function pageName(path: string): string {
  const p = path.split(/[?#]/)[0].replace(/\/$/, '') || '/'
  const names: [RegExp, string][] = [
    [/^\/start\/route$/, '추천 루트'],
    [/^\/start$/, '시작하기'],
    [/^\/board$/, '메인보드'],
    [/^\/flow$/, '흐름 전체 보기'],
    [/^\/route$/, '원정대 흐름'],
    [/^\/rooms\/all$/, '전체 원정대'],
    [/^\/rooms\/design$/, '디자인'],
    [/^\/rooms\/[^/]+\/compare/, '버전 비교'],
    [/^\/rooms\/front$/, 'FE'],
    [/^\/rooms\/back$/, 'BE'],
    [/^\/tools\/compare\/states$/, '상태 화면'],
    [/^\/tools\/compare/, '버전 비교'],
    [/^\/requests\/new$/, '요청 보내기'],
    [/^\/requests\/[^/]+/, '요청 상세'],
    [/^\/notifications$/, '알림'],
    [/^\/me\/tasks$/, '전체 할 일'],
    [/^\/messages$/, '메시지'],
    [/^\/rooms\/[^/]+$/, '방'],
    [/^\/invite\//, '초대'],
  ]
  return names.find(([re]) => re.test(p))?.[1] ?? '메인보드'
}
