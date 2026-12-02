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
  ]
  return names.find(([re]) => re.test(p))?.[1] ?? '메인보드'
}
