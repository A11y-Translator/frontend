// 참여한 모든 원정에서 "내 일" 모으기 — 전체 할 일 화면 · 내 메뉴 숫자에서 같이 써요
import { ME } from '@/data/mock'
import { isMyWork, isOpen, readRequestsOf, useRequests, type HandoffCard } from '@/data/requestStore'
import { useSession, useWorkspace, type Workspace } from '@/data/sessionStore'

export interface MyTaskGroup {
  space: Workspace
  cards: HandoffCard[]
}

/** 원정마다 내 일 (내 일이 없는 원정은 빼요). 지금 원정은 화면 값, 다른 원정은 저장된 값 */
export function useMyTaskGroups(): { me: string; current: Workspace; groups: MyTaskGroup[] } {
  const me = useSession()?.user.name ?? ME.name
  const { current, list } = useWorkspace()
  const live = useRequests()
  const groups = list
    .map((w) => ({ space: w, cards: (w.id === current.id ? live : readRequestsOf(w.id)).filter((c) => isMyWork(c, me)) }))
    .filter((g) => g.cards.length > 0)
  return { me, current, groups }
}

/** 안 끝난 내 일 수 (모든 원정) */
export function useMyOpenTaskCount() {
  return useMyTaskGroups().groups.reduce((n, g) => n + g.cards.filter(isOpen).length, 0)
}
