// Figma 최종 · "03 메인보드 · warm" (1191:10055) — 메인보드.
//  - 위: "메인보드" + 최종 마감 칩 · 오른쪽 "요청 보내기" (예전 "+ 넘겨주기" 자리 · 맨 위 "진행 순서" 줄은 뺐어요)
//  - 2×2 카드: 원정대 흐름 | 디자인 / 백 | 프론트 — 화면이 넉넉하면 한 화면에 꽉 차고, 낮으면 칸이 내용만큼 늘어나 아래로 스크롤 (겹치지 않게)
//  - 원정대 흐름: 산길 미니맵(체크포인트 핀 · 정상 깃발 — 핀 색 = 그 구간 상태) + 지금 급한 일 2개 + 범례
//      · 핀을 누르면 그 구간의 일(막힌 것 → 급한 것 → 최근 끝낸 것) 화면으로. 일이 없는 구간은 루트 상세로
//      · 범례(진행 중 · 완료 · 막힘)를 누르면 아래 목록이 그 상태의 일 2~3개로 바뀌어요 (한 번 더 누르면 원래대로)
//      · 제목 자리 "원정대 흐름 | 내 일": 내 일 = 이 원정에서 내가 만들 일 + 내가 확인할 일만으로 같은 산길 · 범례 · 목록
//  - 방 카드: 방 이름 › · AI 진행 요약 · 최근 자료 · 마지막 메시지 · 보낼 자료 / 받을 자료
//      · 모두 지금 스페이스(= 프로젝트)의 넘겨주기 카드 · 방 대화로 만들어요 (boardLive.ts) — 스페이스를 바꾸면 같이 바뀜
//  - 팀원 (피그마에 없음 · 추가): 팀원마다 맡은 일 · 확인할 일 · 막힘. 일 줄을 누르면 그 사람이 볼 카드(없으면 방)로
//      · 아바타 · 이름을 누르면 작은 프로필 창(역할 · 이메일 · GitHub · 개인 메시지), 오른쪽 "메시지"로 바로 보내기
//      · 시작하기에서 정한 인원보다 팀원이 적으면 빈 자리 + 초대하기
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ME, type RoleId } from '@/data/mock'
import { checkpointRanges, deadlineChip, deadlineText, usePlan } from '@/data/planStore'
import { blockedDays, dueShort, dueState, isMyWork, isOpen, routeText, sortByUrgency, statusText, useRequests } from '@/data/requestStore'
import { useRoomMessages } from '@/data/roomStore'
import { useDemoOn } from '@/data/demoData'
import { useSession, useWorkspace } from '@/data/sessionStore'
import { Page } from '@/layout/Page'
import { Avatar } from '@/ui'
import { useSoon } from '@/ui/toast'
import iconFlag from '@/assets/icon-flag.svg'
import pinFoot from '@/assets/pin-foot.svg'
import { checkpointHref, legendCards, PIN_HEAD, STEP_TEXT, stepKind, liveRoomCard, memberStatuses, type LegendFilter, type LiveRoomCard, type MemberState } from './boardLive'
import { roleInfo, useTeamRoles, type TeamRoleId } from '@/data/roles'
import { InviteDialog } from '@/layout/InviteDialog'
import { unreadFrom, useDMs } from '@/data/dmStore'
import { canEditRole, memberRole, memberRoles, useMyRole, useProject } from '@/data/projectStore'
import { MemberRoleDialog } from '@/layout/MemberRoleDialog'
import { isMock } from '@/api/config'
import type { ProjectMember } from '@/api/types'
import { DmButton, ProfilePopover } from '@/layout/people'

/** 카드 모양 (Figma: 흰 바탕 · 테두리 · 둥근 24 · 부드러운 그림자) */
const CARD = 'flex min-w-0 flex-col rounded-3xl border border-line bg-surface shadow-[0_20px_22px_rgb(28_26_23/0.1)]'

/** Figma 배치: (흐름 · 디자인) / (백 · 프론트) */
const ROOM_ORDER: RoleId[] = ['design', 'back', 'front']

export function MainBoardPage() {
  const plan = usePlan()
  const space = useWorkspace().current.id
  const cards = useRequests()
  const messages = useRoomMessages()
  useDemoOn() // 예시 데이터를 켜고 끄면 방 카드도 다시
  const extraRoles = useTeamRoles().filter((r) => !r.base)
  // 서버 모드: 역할마다 실제 팀원 수 (없으면 방 카드를 빈 방 안내로). 목업은 예시 팀원이 늘 있어요
  const members = useProject().detail?.members
  const people = (role: TeamRoleId) => (isMock || !members ? undefined : members.filter((m) => memberRoles(m).includes(role)).length)

  return (
    <Page>
      {/* 제목 + 최종 마감 칩 (Figma 최종 03 — 요청 보내기는 각 방에서) */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-[11px] gap-y-2">
          <h1 className="text-[clamp(22px,1rem+1.2vw,28px)] leading-[1.35] font-bold tracking-[-0.025em] text-ink">메인보드</h1>
          <p className="rounded-xl bg-fill-2 px-2.5 py-[5px] text-xs font-medium text-ink">{deadlineChip(plan)}</p>
        </div>
      </header>

      <div className="mt-4 grid flex-1 grid-cols-1 gap-4 @4xl:grid-cols-2 @4xl:grid-rows-[repeat(2,minmax(min-content,1fr))]">
        <FlowCard />
        {ROOM_ORDER.map((role) => (
          <RoomCard key={role} card={liveRoomCard(role, space, cards, messages)} people={people(role)} />
        ))}
      </div>

      {/* 시작하기에서 추가한 역할(기획 · QA …)의 방 카드 — 피그마 2×2 자리는 그대로 두고 아래에 이어 붙여요 */}
      {extraRoles.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-4 @4xl:grid-cols-2">
          {extraRoles.map((r) => (
            <RoomCard key={r.id} card={liveRoomCard(r.id, space, cards, messages)} people={people(r.id)} />
          ))}
        </div>
      )}

      <MembersCard cards={cards} />

    </Page>
  )
}

/* ───────── 원정대 흐름 ───────── */

const LEGEND_LIMIT = 3

/** 산길 위 점들: 왼쪽 아래(출발) → 오른쪽 위(정상), 살짝 물결치며 올라가요. 값은 0~1 비율 */
function routePoints(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 1 : i / (n - 1)
    return { x: 0.04 + t * 0.92, y: 0.86 - t * 0.7 + (i % 2 === 0 ? 0.03 : -0.03) * (i === n - 1 ? 0 : 1) }
  })
}

/** 점들을 부드러운 곡선으로 (Catmull-Rom → 베지어) */
function smoothPath(pts: { x: number; y: number }[], w: number, h: number) {
  const p = pts.map((q) => [q.x * w, q.y * h] as const)
  if (p.length < 2) return ''
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i]
    const p1 = p[i]
    const p2 = p[i + 1]
    const p3 = p[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d
}

type FlowScope = 'team' | 'mine'
const SCOPES: { value: FlowScope; label: string }[] = [
  { value: 'team', label: '원정대 흐름' },
  { value: 'mine', label: '내 일' },
]

function FlowCard() {
  const plan = usePlan()
  const allCards = useRequests()
  const myName = useSession()?.user.name ?? ME.name
  const navigate = useNavigate()
  const ranges = checkpointRanges(plan)
  // 탭: 원정대 전체 흐름 / 이 원정에서 내가 맡은 일만 (같은 산길 · 범례 · 목록을 내 일로)
  const [scope, setScope] = useState<FlowScope>('team')
  const cards = scope === 'mine' ? allCards.filter((c) => isMyWork(c, myName)) : allCards
  const [legend, setLegend] = useState<LegendFilter | null>(null)
  // 기본: 기획안 §7-2 정렬(막힘·마감 지남 → 마감 임박 → 확인 대기 → 나머지) 2개 · 범례를 고르면 그 상태 3개까지
  const urgent = legend ? legendCards(legend, cards).slice(0, LEGEND_LIMIT) : sortByUrgency(cards.filter(isOpen)).slice(0, 2)
  const steps = plan.checkpoints.map((c, i) => ({ id: c.id, no: i + 1, name: c.name, kind: stepKind(i + 1, cards), range: ranges[i] }))
  const pts = routePoints(steps.length + 1)
  const summit = pts[pts.length - 1]
  const hasBlocked = steps.some((s) => s.kind === 'blocked')
  const end = deadlineText(plan)

  return (
    <section aria-labelledby="board-flow" className={`${CARD} px-[23px] pt-[22px] pb-[18px]`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="board-flow" className="sr-only">
          {scope === 'mine' ? '이 원정에서 내 일' : '원정대 흐름'}
        </h2>
        <div role="group" aria-label="흐름 보기" className="flex items-baseline gap-3.5">
          {SCOPES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={scope === t.value}
              onClick={() => {
                setScope(t.value)
                setLegend(null)
              }}
              className={`rounded text-[17px] leading-[1.35] tracking-[-0.025em] ${scope === t.value ? 'font-bold text-ink' : 'font-semibold text-muted hover:text-ink'}`}
            >
              {t.label}
              {t.value === 'mine' && <span className="ml-1 font-mono text-xs font-medium text-muted">{allCards.filter((c) => isMyWork(c, myName) && isOpen(c)).length}</span>}
            </button>
          ))}
        </div>
        <Link to="/flow" className="rounded text-xs text-muted hover:text-ink">
          흐름 전체 보기 <span aria-hidden>›</span>
        </Link>
      </div>

      {/* 산길 미니맵 */}
      <div className="relative mx-auto mt-1 min-h-[150px] w-full max-w-[460px] flex-1">
        {/* 핀(머리+막대 ≈ 46px)이 위로, 이름이 아래로 나오니 그만큼 안쪽에서 그려요 */}
        <div className="absolute inset-x-2 top-[50px] bottom-5">
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={smoothPath(pts, 100, 100)} fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeDasharray="3 2.4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <ol aria-label="체크포인트" className="m-0 list-none p-0">
          {steps.map((s, i) => {
            const pt = pts[i]
            const head = (
              <span className={`flex size-[18px] items-center justify-center rounded-full font-mono text-[10px] font-medium ${PIN_HEAD[s.kind]}`}>
                <span aria-hidden>{s.no}</span>
              </span>
            )
            const label = `${s.no}. ${s.name} — ${STEP_TEXT[s.kind]}${s.range ? ` · ${s.range}` : ''}`
            return (
              <li key={s.id} className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}>
                <button
                  type="button"
                  onClick={() => navigate(checkpointHref(s.no, cards))}
                  className="rounded-full hover:ring-2 hover:ring-summit"
                  title={`${s.name} · 이 구간 일 보기`}
                >
                  {head}
                  <span className="sr-only">{label} — 이 구간 일 보기</span>
                </button>
                <span aria-hidden className="h-6 w-[1.2px] bg-contour" />
                <img src={pinFoot} alt="" width={6} height={3} />
                <span aria-hidden className="absolute top-full mt-0.5 text-[10px] leading-[1.35] font-bold whitespace-nowrap text-ink">
                  {s.name}
                </span>
              </li>
            )
          })}
          <li className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left: `${summit.x * 100}%`, top: `${summit.y * 100}%` }}>
            <span className="flex size-[18px] items-center justify-center rounded-full border border-line bg-surface">
              <img src={iconFlag} alt="" width={8.4} height={8.4} />
            </span>
            <span aria-hidden className="h-6 w-[1.2px] bg-contour" />
            <img src={pinFoot} alt="" width={6} height={3} />
            <span className="absolute top-full mt-0.5 text-[10px] leading-[1.35] font-bold whitespace-nowrap text-ink">
              완주<span className="sr-only"> (정상 · {end.short})</span>
            </span>
          </li>
        </ol>
        </div>
      </div>

      {/* 범례 = 거르기: 하나만 켜지고, 켜진 걸 다시 누르면 원래 목록(지금 확인할 일)으로 */}
      <ul aria-label="범례 · 상태로 거르기" className="m-0 mt-3 flex list-none items-center gap-1 self-end p-0 text-[11px] text-muted">
        {(
          [
            ['progress', 'bg-primary', '진행 중'],
            ['done', 'bg-summit', '완료'],
            ...(hasBlocked || legend === 'blocked' ? [['blocked', 'bg-blocked', '막힘']] : []),
          ] as [LegendFilter, string, string][]
        ).map(([value, dot, text]) => (
          <li key={value}>
            <button
              type="button"
              aria-pressed={legend === value}
              onClick={() => setLegend((cur) => (cur === value ? null : value))}
              className={`flex items-center gap-[5px] rounded-full px-2 py-1 ${legend === value ? 'bg-fill-2 font-semibold text-ink' : 'hover:bg-fill-2 hover:text-ink'}`}
            >
              <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
              {text}
            </button>
          </li>
        ))}
      </ul>

      {/* 지금 급한 일 (막힘 → 마감 임박 → 확인 대기) */}
      <ul aria-label={`${scope === 'mine' ? '내 일 · ' : ''}${legend ? `${STEP_TEXT[legend]}인 일` : '지금 확인할 일'}`} aria-live="polite" className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
        {urgent.map((r) => {
          const due = dueState(r)
          const tone = !isOpen(r) ? 'done' : r.blocked ? 'blocked' : due === 'today' || due === 'overdue' ? 'due' : 'progress'
          const right = !isOpen(r) ? statusText(r) : r.blocked ? `${blockedDays(r)}일째 막힘` : due === 'today' ? `오늘 ${dueShort(r.due).replace(/^오늘\s*/, '')}` : statusText(r)
          return (
            <li key={r.id}>
              <Link to={`/requests/${r.id}`} className="flex items-center justify-between gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-3 hover:bg-fill-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden className={`size-2 shrink-0 rounded-full ${tone === 'blocked' ? 'bg-danger' : tone === 'due' ? 'bg-due' : tone === 'done' ? 'bg-summit' : 'bg-primary'}`} />
                  <span className="truncate text-sm leading-[1.35] font-semibold text-ink">{r.title}</span>
                  <span className="shrink-0 text-xs text-muted">{routeText(r)}</span>
                </span>
                <span className={`shrink-0 text-xs font-semibold ${tone === 'blocked' ? 'text-danger' : tone === 'due' ? 'text-due' : 'text-muted'}`}>{right}</span>
              </Link>
            </li>
          )
        })}
        {urgent.length === 0 && (
          <li className="px-1 text-xs text-muted">
            {legend === 'done'
              ? '아직 확인까지 끝낸 일이 없어요.'
              : legend
                ? `${STEP_TEXT[legend]}인 일이 없어요.`
                : scope === 'mine'
                  ? '이 원정에서 지금 맡은 일이 없어요.'
                  : '지금 주고받는 일이 없어요. 모두 확인까지 끝났어요.'}
          </li>
        )}
      </ul>
    </section>
  )
}

/* ───────── 방(역할) 요약 카드 ───────── */

// Figma: 디자인 = 연두 · 백 = 하늘 · 프론트 = 종이색 AI 요약 칸
const AI_BOX: Record<RoleId, string> = {
  design: 'border-[#c7d181] bg-[rgba(242,255,155,0.13)] text-[#646a2f]',
  back: 'border-[#9acfd1] bg-[rgba(185,252,255,0.13)] text-[#3f6464]',
  front: 'border-line bg-canvas text-ink',
}

/** people = 이 역할의 팀원 수 (서버 모드에서만 · 목업은 undefined) */
function RoomCard({ card, people }: { card: LiveRoomCard; people?: number }) {
  const soon = useSoon()
  const [inviting, setInviting] = useState(false)
  const isLeader = useProject().detail?.isLeader !== false
  // 보낼 자료 / 받을 자료: 아직 확인이 안 끝난 넘겨주기 카드 수 (기획안 §7-1)
  const open = useRequests().filter(isOpen)
  const send = open.filter((c) => c.fromRole === card.role).length
  const receive = open.filter((c) => c.toRole === card.role).length
  const role = roleInfo(card.role)
  const headingId = `board-room-${card.role}`
  // 아직 아무도 없고 오간 것도 없는 방 → 진행 상황 대신 빈 방 안내 + 초대하기
  const vacant = people === 0 && send === 0 && receive === 0 && !card.lastMessage && !card.latestLink

  if (vacant)
    return (
      <section aria-labelledby={headingId} className={`${CARD} gap-4 px-6 py-[22px]`}>
        <h2 id={headingId} className="leading-[1.35]">
          <Link to={role.path} className="inline-flex items-end gap-1 rounded hover:underline">
            <span className="text-lg font-semibold tracking-[-0.025em] text-ink">{role.label}</span>
            <span aria-hidden className="text-xl font-medium text-muted">
              ›
            </span>
            <span className="sr-only"> 방으로</span>
          </Link>
        </h2>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-4 py-8 text-center">
          <p className="text-sm font-semibold text-ink">아직 {role.label} 팀원이 없어요</p>
          {isLeader && (
            <button type="button" onClick={() => setInviting(true)} className="rounded-full border border-line bg-surface px-4 py-2 text-[13px] font-medium text-ink hover:bg-fill-3">
              ＋ {role.label} 팀원 초대하기
            </button>
          )}
        </div>
        {inviting && <InviteDialog role={card.role} open onOpenChange={(o) => !o && setInviting(false)} />}
      </section>
    )

  return (
    <section aria-labelledby={headingId} className={`${CARD} gap-4 px-6 py-[22px]`}>
      {/* 방 이름 › → 그 방으로 */}
      <h2 id={headingId} className="leading-[1.35]">
        <Link to={role.path} className="inline-flex items-end gap-1 rounded hover:underline">
          <span className="text-lg font-semibold tracking-[-0.025em] text-ink">{role.label}</span>
          <span aria-hidden className="text-xl font-medium text-muted">
            ›
          </span>
          <span className="sr-only"> 방으로{card.newMessages > 0 ? ` · 새 메시지 ${card.newMessages}개` : ''}</span>
        </Link>
      </h2>

      {/* AI 진행 요약 */}
      <p className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-[13px] leading-[1.35] font-medium ${AI_BOX[card.role as RoleId] ?? AI_BOX.front}`}>
        <span className="shrink-0 rounded-lg bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink">AI</span>
        <span className="min-w-0 truncate">{card.aiSummary}</span>
      </p>

      {/* 가장 최근 자료 (연결할 주소가 아직 없어요) */}
      {card.latestLink ? (
        <button type="button" onClick={soon(`${card.latestLink.title} 열기`)} className="flex w-full items-center gap-2 rounded-xl border border-line py-2 pr-3 pl-2 text-left hover:bg-fill">
          <MiniThumb />
          <span className="shrink-0 rounded-lg bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink uppercase">{card.latestLink.kind}</span>
          <span className="min-w-0 truncate text-[13px] font-medium text-ink">{card.latestLink.title}</span>
          <span aria-hidden className="text-xs font-medium text-muted">
            ↗
          </span>
        </button>
      ) : (
        <p className="flex w-full items-center gap-2 rounded-xl border border-line py-2 pr-3 pl-2 text-[13px] font-medium text-muted">
          <MiniThumb />
          아직 올린 자료가 없어요
        </p>
      )}

      {/* 마지막 메시지 */}
      {card.lastMessage ? (
        <div className="flex flex-col gap-[3px]">
          <p className="flex flex-wrap items-center gap-x-1.5">
            <span className="text-[13px] font-semibold text-ink">{card.lastMessage.title}</span>
            <span className="text-xs text-muted">{card.lastMessage.when}</span>
          </p>
          <p className="line-clamp-2 text-sm leading-[1.35] break-keep whitespace-pre-line text-ink" title={card.lastMessage.lines.join(' ')}>
            {card.lastMessage.lines.join('\n')}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-[3px]">
          <p className="text-[13px] font-semibold text-ink">마지막 메시지</p>
          <p className="text-sm leading-[1.35] text-muted">아직 방에 남긴 메시지가 없어요.</p>
        </div>
      )}

      {/* 보낼 자료 / 받을 자료 */}
      <dl className="m-0 mt-auto flex gap-2.5">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-2xl border border-primary bg-primary px-4 py-3 text-white/65">
          <dt className="text-xs font-medium text-inherit">보낼 자료</dt>
          <dd className="m-0 text-2xl leading-[1.35] font-bold tracking-[-0.025em]">{send}</dd>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-2xl border border-line bg-canvas px-4 py-3">
          <dt className="text-xs font-medium text-muted">받을 자료</dt>
          <dd className="m-0 text-2xl leading-[1.35] font-bold tracking-[-0.025em] text-ink">{receive}</dd>
        </div>
      </dl>
    </section>
  )
}

/* ───────── 팀원 (사람마다 맡은 일 · 확인할 일) ───────── */


const MEMBER_STATE: Record<MemberState, { text: (n: number) => string; className: string }> = {
  blocked: { text: (n) => `${n}건 막힘`, className: 'bg-danger/10 text-danger' },
  confirm: { text: (n) => `확인 ${n}건 대기`, className: 'bg-due/10 text-due' },
  doing: { text: () => '진행 중', className: 'bg-fill-2 text-ink' },
  free: { text: () => '여유', className: 'bg-fill-2 text-muted' },
}

function MembersCard({ cards }: { cards: ReturnType<typeof useRequests> }) {
  // 빈 자리 · 초대하기 → 초대 링크 만들기 (InviteDialog · 서버 POST /projects/:id/invitations)
  const [inviting, setInviting] = useState<TeamRoleId | null>(null)
  const [editing, setEditing] = useState<ProjectMember | null>(null)
  const plan = usePlan()
  const user = useSession()?.user
  const myRole = useMyRole()
  const me = user ? { name: user.name, role: myRole ?? ME.role } : ME
  const project = useProject().detail
  const team = (project?.members ?? []).map((m) => ({ name: m.name, role: memberRole(m) ?? 'design' }))
  const members = memberStatuses(team, cards, me)
  // 시작하기에서 정한 인원보다 적으면 빈 자리
  const empty = plan.roles.flatMap((r) => {
    // 기본 역할은 그 id, 추가한 역할은 일정의 역할 id
    const role = r.role ?? r.id
    // 서버 모드: 한 사람이 여러 역할을 맡으면 그 역할 모두에 들어가요
    const have = project && !isMock ? project.members.filter((m) => memberRoles(m).includes(role)).length : members.filter((m) => m.role === role).length
    const missing = r.people - have
    return missing > 0 ? [{ role, missing }] : []
  })
  const needs = members.filter((m) => m.state === 'blocked' || m.state === 'confirm').length
  const dms = useDMs()
  const myName = me.name

  return (
    <section aria-labelledby="board-members" className={`${CARD} mt-4 gap-4 px-6 py-[22px]`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="board-members" className="text-[17px] leading-[1.35] font-bold tracking-[-0.025em] text-ink">
          팀원 <span className="font-mono text-sm font-medium text-muted">{members.length}명</span>
        </h2>
        {/* 정한 인원이 다 차도 더 초대할 수 있어요 */}
        {project?.isLeader !== false && (plan.roles[0] || project?.roles[0]) && (
          <button
            type="button"
            onClick={() => setInviting((plan.roles[0]?.role ?? plan.roles[0]?.id ?? project?.roles[0]?.role ?? project?.roles[0]?.id) as TeamRoleId)}
            className="ml-auto rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-fill-3"
          >
            ＋ 팀원 초대
          </button>
        )}
        <p className="text-xs text-muted">{needs > 0 ? `${needs}명이 확인하거나 풀어야 할 일이 있어요` : '모두 막힘 없이 진행 중이에요'}</p>
      </div>

      <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 @xl:grid-cols-2 @4xl:grid-cols-3">
        {members.map((m) => {
          const st = MEMBER_STATE[m.state]
          const n = m.state === 'blocked' ? m.blocked.length : m.toConfirm.length
          const role = roleInfo(m.role)
          // 서버 모드: 리더는 누구 역할이든, 나는 내 역할을 바꿀 수 있어요 (MemberRoleDialog)
          const pm = project?.members.find((x) => x.name === m.name) ?? null
          // 리더는 누구 역할이든, 나는 내 역할을 바꾸고 더해요 (목업 데모에서도)
          const editable = !!pm && canEditRole(pm, project)
          return (
            <li key={m.name}>
              {/* 아바타·이름 = 프로필 창 · 가운데 = 그 사람이 볼 일로 · 오른쪽 = 메시지 */}
              <div className="flex items-center gap-3 rounded-2xl border border-line bg-canvas px-3.5 py-3">
                <ProfilePopover name={m.name} role={m.role} className="shrink-0 rounded-full hover:ring-2 hover:ring-summit">
                  <Avatar name={m.name} size={34} />
                  <span className="sr-only">{m.name}</span>
                </ProfilePopover>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    <ProfilePopover name={m.name} role={m.role} className="truncate rounded text-sm font-semibold text-ink hover:underline">
                      {m.name}
                    </ProfilePopover>
                    {m.me && <span className="shrink-0 rounded-md bg-primary px-1.5 text-[10px] font-semibold text-white">나</span>}
                    {editable ? (
                      <button
                        type="button"
                        onClick={() => setEditing(pm)}
                        aria-label={`${m.name} 역할 ${rolesText(pm, role.label)} · 바꾸기`}
                        className="shrink-0 rounded-md px-1.5 text-[11px] font-medium hover:ring-1 hover:ring-current"
                        style={{ color: role.color, background: role.bg }}
                      >
                        {pm && !memberRole(pm) ? '역할 정하기' : rolesText(pm, role.label)} <span aria-hidden>▾</span>
                      </button>
                    ) : (
                      <span className="shrink-0 rounded-md px-1.5 text-[11px] font-medium" style={{ color: role.color, background: role.bg }}>
                        {pm && !isMock && !memberRole(pm) ? '역할 없음' : rolesText(pm, role.label)}
                      </span>
                    )}
                  </span>
                  <Link to={m.path} className="flex w-fit items-center gap-1.5 rounded text-xs text-muted hover:text-ink hover:underline">
                    맡은 일 {m.doing.length} · 확인할 일 {m.toConfirm.length}
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold no-underline ${st.className}`}>{st.text(n)}</span>
                  </Link>
                </span>
                {!m.me && <DmButton name={m.name} role={m.role} unread={unreadFrom(dms, myName, m.name)} />}
              </div>
            </li>
          )
        })}
        {empty.map((e) => (
          <li key={`empty-${e.role}`}>
            <button
              type="button"
              onClick={() => setInviting(e.role)}
              className="flex h-full w-full items-center gap-3 rounded-2xl border border-dashed border-line px-3.5 py-3 text-left text-sm text-muted hover:bg-fill"
            >
              <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center rounded-full border border-dashed border-line">
                ＋
              </span>
              {roleInfo(e.role).label} 빈 자리 {e.missing} · 초대하기
            </button>
          </li>
        ))}
      </ul>
      <MemberRoleDialog member={editing} open={!!editing} onOpenChange={(o) => !o && setEditing(null)} />
      {inviting && <InviteDialog role={inviting} open onOpenChange={(o) => !o && setInviting(null)} />}
    </section>
  )
}

/** 팀원 역할 글자: 여러 역할이면 'FE · BE' (서버 모드) */
function rolesText(pm: ProjectMember | null, fallback: string) {
  if (!pm) return fallback
  const all = memberRoles(pm)
  return all.length > 1 ? all.map((r) => roleInfo(r).label).join(' · ') : fallback
}

/** 자료 옆 작은 화면 그림 (피그마 Mini thumb — 도형으로만 된 장식) */
function MiniThumb() {
  const bar = 'absolute bg-contour'
  return (
    <span aria-hidden className="relative block h-10 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-canvas">
      <span className="absolute top-[3px] left-[14px] block h-[49px] w-[30px] rounded-[3px] bg-canvas shadow-[0_2px_3px_rgb(28_26_23/0.08)]">
        <span className={`${bar} top-[6.84px] left-[3.8px] h-[2.28px] w-[15.2px] rounded-[2px]`} />
        <span className={`${bar} top-[10.64px] left-[3.8px] h-[1.52px] w-[20.52px] rounded-[2px]`} />
        <span className={`${bar} top-[17.48px] left-[3.8px] h-[4.56px] w-[22.04px] rounded-[1.14px]`} />
        <span className={`${bar} top-[23.56px] left-[3.8px] h-[4.56px] w-[22.04px] rounded-[1.14px]`} />
        <span className="absolute top-[31.92px] left-[3.8px] h-[5.32px] w-[22.04px] rounded-[1.14px] bg-canvas" />
        <span className={`${bar} top-[40.28px] left-[9.12px] h-[1.52px] w-[11.4px] rounded-[2px]`} />
      </span>
    </span>
  )
}
