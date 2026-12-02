// 프로젝트의 역할(= 방) 목록. 기본 역할(디자인 · FE · BE)에, 시작하기 "+ 역할 추가"로 넣은 역할(기획 · QA …)이 더해져요.
//  - 기본 역할은 피그마 색 · 방 화면 그대로 (mock.ts 의 ROLE)
//  - 추가한 역할은 방이 /rooms/<역할 id> 에 생기고, 색은 아래 팔레트에서 차례로 받아요
//  - 넘겨주기 카드의 보내는 · 받는 역할도 추가한 역할까지 고를 수 있어요 (TeamRoleId)
// 역할 정보를 꺼낼 때는 ROLE[id] 대신 roleInfo(id) — 추가한 역할도 알맞은 이름 · 색 · 주소가 나와요.
import { getPlan, usePlan, type Plan } from './planStore'
import { ROLE, type RoleId } from './mock'

/** 기본 역할 id 또는 추가한 역할 id (예: 'design' · 'r1abc') */
export type TeamRoleId = string

export interface TeamRole {
  id: TeamRoleId
  label: string
  /** 글자 · 점 색 */
  color: string
  /** 칩 바탕색 */
  bg: string
  /** 방 주소 */
  path: string
  /** 기본 역할이면 그 id */
  base?: RoleId
}

// 추가한 역할의 색 (밝은 바탕 · 어두운 사이드바 모두에서 보이게 중간 밝기)
const PALETTE: { color: string; bg: string }[] = [
  { color: '#7a52c7', bg: '#ede6fa' },
  { color: '#b2582f', bg: '#f8e7dd' },
  { color: '#2f7ab2', bg: '#dfedf8' },
  { color: '#a3407a', bg: '#f6e2ee' },
  { color: '#5f7d2e', bg: '#e8f0da' },
]

export const isBaseRole = (id: TeamRoleId): id is RoleId => id in ROLE

/** 일정에 든 역할들 → 방 목록 (일정 순서 그대로) */
export function teamRoles(plan: Pick<Plan, 'roles'> = getPlan()): TeamRole[] {
  let custom = 0
  const list: TeamRole[] = []
  for (const r of plan.roles) {
    if (r.role) {
      list.push({ id: r.role, ...ROLE[r.role], base: r.role })
      continue
    }
    const tone = PALETTE[custom++ % PALETTE.length]
    list.push({ id: r.id, label: r.label, ...tone, path: `/rooms/${r.id}` })
  }
  // 기본 역할은 일정에서 빠져 있어도 방은 있어요 (피그마 방 화면)
  for (const id of Object.keys(ROLE) as RoleId[]) if (!list.some((t) => t.id === id)) list.push({ id, ...ROLE[id], base: id })
  return list
}

/** 화면에서: 지금 프로젝트의 역할 목록 (일정이 바뀌면 같이 바뀜) */
export function useTeamRoles(): TeamRole[] {
  return teamRoles(usePlan())
}

/** 역할 하나의 이름 · 색 · 주소. 지워진 역할이면 이름만 id 로 */
export function roleInfo(id: TeamRoleId, roles: TeamRole[] = teamRoles()): TeamRole {
  if (isBaseRole(id)) return { id, ...ROLE[id], base: id }
  return roles.find((r) => r.id === id) ?? { id, label: '지난 역할', color: 'var(--color-muted)', bg: 'var(--color-fill-2)', path: '/rooms/all' }
}

/** 화면에서 쓰는 roleInfo — 일정이 바뀌면 다시 그려져요 */
export function useRoleInfo(): (id: TeamRoleId) => TeamRole {
  const roles = useTeamRoles()
  return (id) => roleInfo(id, roles)
}
