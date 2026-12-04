// Figma: Sidebar (Section 3 · warm, 1123:7417) — 짙은 갈색 틀 위 사이드바.
//   위쪽 묶음(둥근 어두운 패널): 팀 스페이스 이름 + 시작하기 · 메인보드 · 알림 (동그란 아이콘 + 알약 모양 메뉴)
//   그 아래: 원정대(방) / 도구 / 맨 아래 나
// 모양 3가지 (AppLayout · useSidebar 가 정함)
//  - 펼침: 피그마 그대로 (폭 --sidebar-w, 기본 240px)
//  - 접힘(collapsed): 얇은 사이드바 (64px). 주 메뉴는 동그란 아이콘만, 방은 점만 — 이름은 화면낭독기 글자 + 마우스 · 키보드로 가면 옆에 이름표(./navTip)
//  - 맨 위 « / » 버튼으로 접고 펼쳐요 (경계를 끌거나, 경계에서 Enter 도 그대로)
//    ※ 접힌 모양은 피그마에 없어 기존 웹의 "줄이기" 동작을 그대로 가져온 것
//  - 서랍(drawer): 모바일에서 ☰ 로 여는 메뉴. 펼침과 같고 닫기 버튼 · 메뉴를 고르면 닫힘
// 숫자: 알림 = 안 읽은 알림 수 · 방 = 아직 안 끝난 넘겨주기 카드 수 (둘 다 저장소에서 계산)
// 팀 스페이스 이름 · 맨 아래 내 이름을 누르면 작은 메뉴가 열려요 (Radix DropdownMenu — 방향키 · Enter · Esc)
// 접힌 사이드바에는 스페이스 이름이 없어서, 맨 위 깃발에 마우스를 올리면 프로젝트(스페이스) 고르기가 옆에 떠요
//   · 키보드는 깃발에서 → 키로 열고 Esc 로 닫아요 (SpaceHoverMenu)
// 시작하기 줄은 피그마대로 늘 있어요. 다만 시작하기 화면(기획안 넣기)은 새 프로젝트에서만 —
//   · 새 프로젝트: 시작하기 화면(/start) · 진행 중인 프로젝트: 그 프로젝트의 추천 루트(/start/route, 피그마 "시작하기/map")
//   (data/planStore 의 isStarted)
// 프로젝트를 바꾸면 그 프로젝트의 첫 화면(메인보드 또는 시작하기)으로, "프로젝트 추가하기"는 새 프로젝트를 만들고 시작하기로
import { useMyRole, useMyRoles } from '@/data/projectStore'
import { isMock } from '@/api/config'
import * as Menu from '@radix-ui/react-dropdown-menu'
import * as Popover from '@radix-ui/react-popover'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ROOMS } from '@/data/mock'
import { useUnreadCount } from '@/data/notificationStore'
import { isOpen, useRequests } from '@/data/requestStore'
import { isStarted, projectHome, usePlan } from '@/data/planStore'
import { useTeamRoles } from '@/data/roles'
import { NewProjectDialog } from './NewProjectDialog'
import { useNavTip } from './navTip'
import { ProfileDialog } from './ProfileDialog'
import { useMyProfile } from '@/data/myProfile'
import { setDemoOn, useDemoOn } from '@/data/demoData'
import { useUnreadDMs } from '@/data/dmStore'
import { githubUrl, useMyGithub } from '@/data/people'
import { useMyOpenTaskCount } from '@/pages/me/myTasks'
import { deleteWorkspace, selectWorkspace, signOut, useSession, useWorkspace, type Workspace } from '@/data/sessionStore'
import { hydrateAll } from '@/data/hydrate'
import { errorMessage } from '@/api'
import { Avatar, Mono } from '@/ui'
import { useToast } from '@/ui/toast'
import iconDropdown from '@/assets/icon-dropdown.svg'
import iconStart from '@/assets/icon-start.svg'
import iconBoard from '@/assets/icon-board.svg'
import iconBell from '@/assets/icon-bell.svg'
import dotsAll from '@/assets/dots-all.svg'
import iconA11y from '@/assets/icon-a11y.svg'
import { roleInfo } from '@/data/roles'

interface SidebarProps {
  collapsed?: boolean
  /** 서랍 모드: 닫기 버튼과 메뉴 선택 시 호출 */
  onClose?: () => void
  /** 사용자가 경계를 끌어 정한 펼친 폭 */
  width?: number
  /** 폭 바뀔 때 부드럽게 (끄는 중에는 끔) */
  animate?: boolean
  /** 접기 · 펼치기 버튼 (넓은 화면에서만 — 서랍에는 없음) */
  onToggleCollapse?: () => void
  ref?: Ref<HTMLElement>
}

/** « 접기 / » 펼치기 화살표 */
function Chevrons({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {dir === 'left' ? <path d="M9.5 4.5L5 9l4.5 4.5M14 4.5L9.5 9l4.5 4.5" /> : <path d="M4 4.5L8.5 9 4 13.5M8.5 4.5L13 9l-4.5 4.5" />}
    </svg>
  )
}

// 지금 화면인 메뉴: 왼쪽이 밝은 가로 그라데이션 알약 + 옅은 테두리
const ACTIVE = 'border-white/[0.08] bg-linear-to-r from-white/[0.22] to-white/[0.02] text-white'
const IDLE = 'border-transparent text-white/[0.72] hover:bg-white/[0.06]'

/** 주 메뉴 줄 (시작하기 · 메인보드 · 알림): 동그란 아이콘(40px) + 이름 */
function mainRowClass(collapsed: boolean, active: boolean) {
  return `relative flex items-center rounded-full border text-sm font-medium whitespace-nowrap ${
    collapsed ? 'size-[42px] justify-center' : 'w-full justify-between py-1 pr-3 pl-1'
  } ${active ? ACTIVE : IDLE}`
}

/** 방 · 도구 줄: 점(또는 작은 아이콘) + 이름 */
function rowClass(collapsed: boolean, active: boolean) {
  return `relative flex items-center rounded-full border text-sm font-medium whitespace-nowrap ${
    collapsed ? 'size-10 justify-center' : 'w-full justify-between p-2.5'
  } ${active ? ACTIVE : IDLE}`
}

function IconCircle({ src, active }: { src: string; active: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-10 shrink-0 items-center justify-center rounded-full border ${
        active ? 'border-white/[0.18] bg-white/[0.28]' : 'border-white/[0.05] bg-white/[0.08]'
      }`}
    >
      <img src={src} alt="" width={18} height={18} />
    </span>
  )
}

// 작은 메뉴(드롭다운) 모양 — 시작하기의 팝오버와 같은 면 · 테두리. 서랍(z-50) 위에도 보이게 z-60
const MENU = 'z-[60] min-w-[200px] max-w-[280px] rounded-2xl border border-line bg-surface p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)] outline-none'
const MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium outline-none select-none data-[highlighted]:bg-fill-3'
const MENU_LABEL = 'px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-muted'

/** 원정(프로젝트 스페이스) 지우기 — 목록의 X. 한 번 묻고 지워요. 지금 원정을 지우면 남은 첫 원정의 첫 화면으로 */
function useDeleteSpace(after?: () => void) {
  const toast = useToast()
  const navigate = useNavigate()
  const workspace = useWorkspace()
  return async (w: Workspace) => {
    if (workspace.list.length <= 1) {
      toast('마지막 원정은 지울 수 없어요')
      return
    }
    if (!window.confirm(`'${w.name}' 원정을 지울까요? 일정 · 카드 · 방 대화도 같이 지워져요.`)) return
    try {
      const next = await deleteWorkspace(w.id)
      if (!isMock) await hydrateAll()
      if (next) navigate(projectHome())
      after?.()
      toast(`원정을 지웠어요 · ${w.name}`)
    } catch (e) {
      toast(`원정을 못 지웠어요 · ${errorMessage(e)}`)
    }
  }
}

function XIcon() {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M3 3l6 6M9 3l-6 6" />
    </svg>
  )
}

const SPACE_X = 'flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted outline-none hover:bg-fill-3 hover:text-ink focus-visible:bg-fill-3 focus-visible:text-ink data-[highlighted]:bg-fill-3 data-[highlighted]:text-ink'

/** 접힌 사이드바의 깃발 → 마우스를 올리면 프로젝트(스페이스) 목록이 오른쪽에 떠요. 링크는 그대로 시작하기로 가요 */
function SpaceHoverMenu({ children, onAddProject }: { children: ReactNode; /** 프로젝트 추가하기 → 이름 정하는 창 */ onAddProject: () => void }) {
  const workspace = useWorkspace()
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const byKeyboard = useRef(false)
  const closeTimer = useRef<number | undefined>(undefined)
  const keep = () => {
    window.clearTimeout(closeTimer.current)
    setOpen(true)
  }
  const later = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(false), 180)
  }
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])
  const removeSpace = useDeleteSpace()

  // 깃발에서 고르면: 출발한 원정 → 원정 진행(3D 진행도, /start/route) · 새 원정 → 시작하기
  const choose = (id: string) => {
    setOpen(false)
    if (id === workspace.current.id) {
      navigate(isStarted() ? '/start/route' : '/start')
      return
    }
    if (!selectWorkspace(id)) {
      toast('서버에서는 아직 원정을 바꿀 수 없어요 · 가장 최근에 들어간 원정이 열려요')
      return
    }
    navigate(isStarted() ? '/start/route' : '/start')
    toast(`원정을 바꿨어요 · ${workspace.list.find((w) => w.id === id)?.name ?? ''}`)
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false)
      }}
    >
      <Popover.Anchor asChild>
        {/* 감싸는 칸은 마우스 올림 · 안쪽 링크(초점 받는 진짜 요소)에서 올라온 → 키만 받아요 */}
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <div
          ref={wrapRef}
          onMouseEnter={() => {
            byKeyboard.current = false
            keep()
          }}
          onMouseLeave={later}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
              e.preventDefault()
              byKeyboard.current = true
              keep()
              // 열린 뒤 지금 프로젝트에 초점
              requestAnimationFrame(() => listRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus())
            }
          }}
        >
          {children}
          <span className="sr-only">, → 키로 원정 바꾸기 ({workspace.current.name})</span>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="start"
          sideOffset={12}
          onMouseEnter={keep}
          onMouseLeave={later}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (byKeyboard.current) wrapRef.current?.querySelector<HTMLElement>('a')?.focus()
          }}
          className={`theme-dark ${MENU}`}
        >
          <div ref={listRef} role="group" aria-label="원정 바꾸기">
            <p className={MENU_LABEL}>현재 원정</p>
            {workspace.list.map((w) => {
              const current = w.id === workspace.current.id
              return (
                <div key={w.id} className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-pressed={current}
                    onClick={() => choose(w.id)}
                    className={`${MENU_ITEM} min-w-0 flex-1 text-ink hover:bg-fill-3 focus-visible:bg-fill-3`}
                  >
                    <span className="min-w-0 flex-1 truncate text-left">{w.name}</span>
                    {current && (
                      <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-summit">
                        <path d="M2.5 7.5l3 3 6-7" />
                      </svg>
                    )}
                  </button>
                  <button type="button" aria-label={`${w.name} 원정 지우기`} title="원정 지우기" onClick={() => void removeSpace(w)} className={SPACE_X}>
                    <XIcon />
                  </button>
                </div>
              )
            })}
            <div aria-hidden className="mx-1 my-1.5 h-px bg-line" />
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onAddProject()
              }}
              className={`${MENU_ITEM} text-ink hover:bg-fill-3 focus-visible:bg-fill-3`}
            >
              <span aria-hidden>+</span>
              새 원정 시작
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function SectionLabel({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  if (collapsed) return <div aria-hidden className="mx-auto mt-3 mb-1 h-px w-6 bg-line" />
  return <p className="px-2.5 pt-[18px] pb-1.5 text-xs font-medium text-muted">{children}</p>
}

const MAIN_MENU = [
  { to: '/start', label: '시작하기', icon: iconStart },
  { to: '/board', label: '메인보드', icon: iconBoard },
  { to: '/notifications', label: '알림', icon: iconBell },
] as const

/** 도구: 웹 접근성 검사 (Figma 최종 — 버전 비교는 프론트 방의 "버전 비교" 탭, 상태 화면은 주소 /tools/compare/states 로 가요) */
const TOOLS: { to: string; label: string; icon: ReactNode; end?: boolean; also?: string[] }[] = [
  { to: '/a11y', label: '웹 접근성 검사', icon: <img src={iconA11y} alt="" width={12} height={12} className="shrink-0" /> },
]

export function Sidebar({ collapsed = false, onClose, width, animate = true, onToggleCollapse, ref }: SidebarProps) {
  const { tipProps, tip } = useNavTip(collapsed)
  const myRole = useMyRole()
  const myRoles = useMyRoles()
  const drawer = !!onClose
  const location = useLocation()
  const toast = useToast()
  const user = useSession()?.user
  const workspace = useWorkspace()
  const navigate = useNavigate()
  const removeSpace = useDeleteSpace(onClose)
  // 프로젝트 추가하기 → 이름 정하는 창 (NewProjectDialog)
  const [addingProject, setAddingProject] = useState(false)
  // 내 메뉴: 전체 할 일 수 · 안 읽은 메시지 · GitHub (선택)
  const [editingProfile, setEditingProfile] = useState(false)
  const myEmail = useMyProfile().email
  const myGithub = useMyGithub()
  const demo = useDemoOn()
  const unreadDMs = useUnreadDMs()
  const myOpenTasks = useMyOpenTaskCount()
  // 진행 중인 프로젝트면 시작하기는 숨겨요
  const started = isStarted(usePlan())
  // 알림 배지: 안 읽은 알림 수 (로그인 전에는 없음)
  const unreadAll = useUnreadCount()
  const unread = user ? unreadAll : 0
  // 방 숫자: 아직 확인이 안 끝난 넘겨주기 카드 중 그 방이 보내거나 받는 것 (전체 = 모두)
  const open = useRequests().filter(isOpen)
  // 방 목록: 전체 원정대 + 이 프로젝트의 역할 (시작하기에서 추가한 역할도 방이 생겨요)
  const teamRoles = useTeamRoles()
  const rooms = [ROOMS[0], ...teamRoles.map((r) => ({ id: r.id, label: r.label, path: r.path }))]
  const roomCount = (id: string) => (id === 'all' ? open.length : open.filter((c) => c.fromRole === id || c.toRole === id).length)

  return (
    <nav
      ref={ref}
      aria-label="주 메뉴"
      style={!collapsed && !drawer && width ? { width } : undefined}
      className={`theme-dark flex h-full shrink-0 flex-col gap-4 overflow-x-hidden overflow-y-auto bg-nav py-3 ${animate ? 'transition-[width] duration-200' : ''} ${
        collapsed ? 'w-16 items-center px-2' : drawer ? 'w-full px-3' : 'w-(--sidebar-w) px-3'
      }`}
    >
      {collapsed && onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="메뉴 펼치기"
          aria-expanded={false}
          {...tipProps('메뉴 펼치기')}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-white/[0.72] hover:bg-white/[0.08] hover:text-white"
        >
          <Chevrons dir="right" />
        </button>
      )}
      {/* 위쪽 묶음: 팀 스페이스 + 주 메뉴 (둥근 어두운 패널) */}
      <div className={`panel-dark flex w-full flex-col gap-4 rounded-[32px] ${collapsed ? 'items-center px-0.5 py-1' : 'px-2 pt-6 pb-2'}`}>
        {!collapsed && (
          <div className="flex w-full items-center justify-between px-2">
            {user ? (
              // 팀 스페이스 고르기 — 스페이스 = 프로젝트라 일정 · 카드 · 방 · 알림 · 접근성 검사가 그 스페이스 것으로 바뀌어요 (api/storage 의 spaceKey)
              <Menu.Root>
                <Menu.Trigger className="flex min-w-0 items-center gap-1.5 rounded-lg text-sm font-medium text-white">
                  <span className="truncate">{workspace.current.name}</span>
                  <img src={iconDropdown} alt="" width={19} height={19} className="shrink-0" />
                  <span className="sr-only">, 원정 바꾸기</span>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Content align="start" sideOffset={8} className={`theme-dark ${MENU}`}>
                    <Menu.Label className={MENU_LABEL}>현재 원정</Menu.Label>
                    <Menu.RadioGroup
                      value={workspace.current.id}
                      onValueChange={(id) => {
                        if (id === workspace.current.id) return
                        if (!selectWorkspace(id)) {
                          toast('서버에서는 아직 원정을 바꿀 수 없어요 · 가장 최근에 들어간 원정이 열려요')
                          return
                        }
                        navigate(projectHome())
                        onClose?.()
                        toast(`원정을 바꿨어요 · ${workspace.list.find((w) => w.id === id)?.name ?? ''}`)
                      }}
                    >
                      {workspace.list.map((w) => (
                        // 원정 이름(고르기) 옆 X(지우기) — 둘 다 메뉴 항목이라 방향키로 갈 수 있어요
                        <div key={w.id} className="flex items-center gap-0.5">
                          <Menu.RadioItem value={w.id} className={`${MENU_ITEM} min-w-0 flex-1 text-ink`}>
                            <span className="min-w-0 flex-1 truncate">{w.name}</span>
                            <Menu.ItemIndicator className="shrink-0 text-summit">
                              <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M2.5 7.5l3 3 6-7" />
                              </svg>
                            </Menu.ItemIndicator>
                          </Menu.RadioItem>
                          <Menu.Item aria-label={`${w.name} 원정 지우기`} title="원정 지우기" onSelect={() => void removeSpace(w)} className={SPACE_X}>
                            <XIcon />
                          </Menu.Item>
                        </div>
                      ))}
                    </Menu.RadioGroup>
                    <Menu.Separator className="mx-1 my-1.5 h-px bg-line" />
                    {/* 새 스페이스 만들기는 서버가 있어야 해서 흐리게 두고, 누르면 이유를 알려 줌 */}
                    <Menu.Item
                      onSelect={() => setAddingProject(true)}
                      className={`${MENU_ITEM} text-ink`}
                    >
                      <span aria-hidden>+</span>
                      새 원정 시작
                    </Menu.Item>
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
            ) : (
              <p className="truncate text-sm font-medium text-white">{workspace.current.name}</p>
            )}
            {!drawer && onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="메뉴 접기"
                aria-expanded
                title="메뉴 접기"
                className="-my-2 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-white/[0.72] hover:bg-white/[0.08] hover:text-white"
              >
                <Chevrons dir="left" />
              </button>
            )}
            {drawer && (
              <button type="button" onClick={onClose} aria-label="메뉴 닫기" className="-my-2 flex size-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-white/[0.06]">
                <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            )}
          </div>
        )}

        {/* 주 메뉴 */}
        <ul className={`flex w-full flex-col gap-1 ${collapsed ? 'items-center' : ''}`}>
          {MAIN_MENU.map((m) => {
            // 진행 중인 프로젝트의 시작하기 = 그 프로젝트의 추천 루트
            const to = m.to === '/start' && started ? '/start/route' : m.to
            const badge = m.to === '/notifications' ? unread : 0
            const link = (
                <NavLink
                  to={to}
                  onClick={onClose}
                  className={({ isActive }) => mainRowClass(collapsed, isActive)}
                >
                  {({ isActive }) => (
                    <>
                      <span className={`flex items-center ${collapsed ? '' : 'gap-3'}`}>
                        <IconCircle src={m.icon} active={isActive} />
                        {collapsed ? <span className="sr-only">{m.label}</span> : m.label}
                      </span>
                      {badge > 0 &&
                        (collapsed ? (
                          <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-danger" />
                        ) : (
                          <Mono className="px-1.5 text-[10px] text-danger">{badge}</Mono>
                        ))}
                      {badge > 0 && <span className="sr-only">, 새 알림 {badge}개</span>}
                    </>
                  )}
                </NavLink>
            )
            // 접힌 모양 · 로그인 후: 깃발(시작하기)에 프로젝트 고르기를 붙여요
            return (
              <li key={m.to} {...(collapsed && user && m.to === '/start' ? {} : tipProps(badge > 0 ? `${m.label} · 새 알림 ${badge}개` : m.label))}>
                {collapsed && user && m.to === '/start' ? <SpaceHoverMenu onAddProject={() => setAddingProject(true)}>{link}</SpaceHoverMenu> : link}
              </li>
            )
          })}
        </ul>
      </div>

      {/* 원정대 (방) */}
      <div className="w-full">
        <SectionLabel collapsed={collapsed}>원정대</SectionLabel>
        <ul className={`flex flex-col gap-1 ${collapsed ? 'items-center' : ''}`}>
          {rooms.map((room) => {
            const count = roomCount(room.id)
            return (
              <li key={room.id} {...tipProps(`${room.label} 방 · 진행 중 ${count}`)}>
                <NavLink to={room.path} onClick={onClose} className={({ isActive }) => rowClass(collapsed, isActive)}>
                  <span className={`flex items-center ${collapsed ? '' : 'gap-2.5'}`}>
                    {room.id === 'all' ? (
                      <img src={dotsAll} alt="" width={16} height={4} className="shrink-0" />
                    ) : (
                      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: roleInfo(room.id).color }} />
                    )}
                    {collapsed ? <span className="sr-only">{room.label}</span> : room.label}
                  </span>
                  {!collapsed && <Mono className="px-1.5 text-[10px] text-faint">{count}</Mono>}
                  <span className="sr-only">, 진행 중인 넘겨주기 {count}개</span>
                </NavLink>
              </li>
            )
          })}
        </ul>
      </div>

      {/* 도구 */}
      <div className="w-full">
        <SectionLabel collapsed={collapsed}>도구</SectionLabel>
        <ul className={`flex flex-col gap-1 ${collapsed ? 'items-center' : ''}`}>
          {TOOLS.map((t) => (
            <li key={t.to} {...tipProps(t.label)}>
              <NavLink
                to={t.to}
                end={t.end}
                onClick={onClose}
                className={({ isActive }) => rowClass(collapsed, isActive || t.also?.some((p) => location.pathname.startsWith(p)) === true)}
              >
                <span className={`flex items-center ${collapsed ? '' : 'gap-2.5'}`}>
                  {t.icon}
                  {collapsed ? <span className="sr-only">{t.label}</span> : t.label}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      </div>

      <div className="min-h-px flex-1" />

      {/* 나 — 누르면 이름 · 역할과 로그아웃 (로그인 전에는 없음) */}
      {user && (
        <Menu.Root>
          <Menu.Trigger
            {...tipProps(`${user.name} · 내 메뉴`)}
            className={`flex shrink-0 items-center gap-2.5 text-left hover:bg-white/[0.1] ${
              collapsed ? 'size-10 justify-center rounded-full' : 'w-full rounded-3xl border border-white/[0.06] bg-white/[0.06] p-2'
            }`}
          >
            <Avatar name={user.name} size={32} />
            {collapsed ? <span className="sr-only">{user.name}</span> : <span className="truncate text-[13px] font-medium text-white">{user.name}</span>}
            <span className="sr-only">, 내 계정 메뉴</span>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="start" side="top" sideOffset={8} className={`theme-dark ${MENU}`}>
              <div className="flex items-center gap-2.5 px-2.5 py-2">
                <Avatar name={user.name} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px] font-semibold text-ink">{user.name}</span>
                  <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted">
                    {myRole ? (
                      <>
                        <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: roleInfo(myRole).color }} />
                        <span className="shrink-0">{(myRoles ?? [myRole]).map((r) => roleInfo(r).label).join(' · ')}</span>
                      </>
                    ) : (
                      <span className="shrink-0">역할 없음</span>
                    )}
                    {(myEmail || user.email) && <span className="truncate">· {myEmail || user.email}</span>}
                  </span>
                </div>
              </div>
              <Menu.Separator className="mx-1 my-1.5 h-px bg-line" />
              <Menu.Item asChild className={`${MENU_ITEM} text-ink`}>
                <Link to="/me/tasks" onClick={onClose}>
                  전체 할 일
                  <span className="ml-auto font-mono text-[11px] text-muted">{myOpenTasks}</span>
                </Link>
              </Menu.Item>
              <Menu.Item asChild className={`${MENU_ITEM} text-ink`}>
                <Link to="/messages" onClick={onClose}>
                  메시지
                  {unreadDMs > 0 && (
                    <span className="ml-auto rounded-full bg-danger px-1.5 text-[10px] leading-4 font-bold text-white">
                      {unreadDMs}
                      <span className="sr-only">개 안 읽음</span>
                    </span>
                  )}
                </Link>
              </Menu.Item>
              {myGithub ? (
                <>
                  <Menu.Item asChild className={`${MENU_ITEM} text-ink`}>
                    <a href={githubUrl(myGithub)} target="_blank" rel="noopener noreferrer">
                      내 GitHub <span aria-hidden>↗</span>
                      <span className="ml-auto truncate font-mono text-[11px] text-muted">@{myGithub}</span>
                      <span className="sr-only">(새 탭)</span>
                    </a>
                  </Menu.Item>
                </>
              ) : null}
              <Menu.Item onSelect={() => setEditingProfile(true)} className={`${MENU_ITEM} text-ink`}>
                프로필 수정
              </Menu.Item>
              {!isMock && (
                <Menu.CheckboxItem
                  checked={demo}
                  onCheckedChange={(v) => setDemoOn(v === true)}
                  onSelect={(e) => e.preventDefault()}
                  className={`${MENU_ITEM} text-ink`}
                >
                  예시 데이터 보기
                  <span aria-hidden className={`ml-auto flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${demo ? 'bg-ink' : 'bg-fill-2'}`}>
                    <span className={`size-3 rounded-full bg-canvas transition-transform ${demo ? 'translate-x-3' : ''}`} />
                  </span>
                </Menu.CheckboxItem>
              )}
              <Menu.Separator className="mx-1 my-1.5 h-px bg-line" />
              <Menu.Item
                onSelect={() => {
                  // 세션을 지우면 라우터가 로그인 화면으로 보냄 (router.tsx 의 RequireAuth)
                  onClose?.()
                  signOut()
                  toast('로그아웃했어요')
                }}
                className={`${MENU_ITEM} text-ink`}
              >
                로그아웃
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
      <NewProjectDialog open={addingProject} onOpenChange={setAddingProject} onCreated={onClose} />
      <ProfileDialog open={editingProfile} onOpenChange={setEditingProfile} />
      {tip}
    </nav>
  )
}
