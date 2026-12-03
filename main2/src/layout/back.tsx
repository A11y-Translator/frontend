// 뒤로 가기 — 세부 화면의 ‹ 버튼 · 창 닫기가 "바로 전에 보던 화면"으로 돌아가게 (./lastPage 의 previousPage)
//  - 앱 안에서 넘어왔으면 브라우저 뒤로(navigate(-1)) → 스크롤 · 고른 탭까지 그대로
//  - 주소를 직접 열었으면 그 화면이 정한 기본 자리(fallback)로
import type { MouseEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { pageName, previousPage } from './lastPage'

/** 돌아갈 곳 · 그 이름 · 돌아가기 함수 */
export function useBack(fallback: string, fallbackName?: string) {
  const navigate = useNavigate()
  const prev = previousPage()
  const to = prev ?? fallback
  const name = prev ? pageName(prev) : (fallbackName ?? pageName(fallback))
  const go = () => (prev ? navigate(-1) : navigate(fallback))
  return { to, name, go }
}

/** ‹ 돌아가기 링크 (글자 없이 ‹ 만 보이고, 화면낭독기에는 "○○(으)로 돌아가기") */
export function BackLink({ fallback, fallbackName, className, children }: { fallback: string; fallbackName?: string; className?: string; children?: ReactNode }) {
  const back = useBack(fallback, fallbackName)
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return // 새 탭으로 열기는 그대로
    e.preventDefault()
    back.go()
  }
  return (
    <Link to={back.to} onClick={onClick} aria-label={`${back.name}(으)로 돌아가기`} title={`${back.name}(으)로 돌아가기`} className={className}>
      {children ?? <span aria-hidden>‹</span>}
    </Link>
  )
}
