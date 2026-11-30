// Figma 최종 · "03 메인보드 · warm" (1191:10055) — 메인보드.
//  - 위: "메인보드" + 최종 마감 칩 · 오른쪽 "요청 보내기" (예전 "+ 넘겨주기" 자리 · 맨 위 "진행 순서" 줄은 뺐어요)
//  - 2×2 카드: 원정대 흐름 | 디자인 / 백 | 프론트 — 넓은 화면에서는 스크롤 없이 한 화면에 들어가요
//  - 원정대 흐름: 산길 미니맵(체크포인트 핀 · 정상 깃발 — 핀 색 = 그 구간 상태) + 지금 급한 일 2개 + 범례
//      · 2번 핀(메인 피드 구간)을 누르면 "2구간 할 일 추천" 시트가 열려요
//  - 방 카드: 방 이름 › · AI 진행 요약 · 최근 자료 · 마지막 메시지 · 보낼 자료 / 받을 자료
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ROLE, type RoleId } from '@/data/mock'
import { checkpointRanges, deadlineChip, deadlineText, usePlan } from '@/data/planStore'
import { blockedDays, dueShort, dueState, isOpen, routeText, sortByUrgency, statusText, useRequests, type HandoffCard } from '@/data/requestStore'
import { useSession } from '@/data/sessionStore'
import { Page } from '@/layout/Page'
import { useSoon } from '@/ui/toast'
import iconFlag from '@/assets/icon-flag.svg'
import pinFoot from '@/assets/pin-foot.svg'
import { ROOM_CARDS, type RoomCardData } from './boardData'
import { SectionTodoSheet } from './SectionTodoSheet'

/** 2구간(메인 피드)에 들어서면 할 일 추천 시트를 열 수 있어요 */
const SHEET_CHECKPOINT = 2

/** 카드 모양 (Figma: 흰 바탕 · 테두리 · 둥근 24 · 부드러운 그림자) */
const CARD = 'flex min-w-0 flex-col rounded-3xl border border-line bg-surface shadow-[0_20px_22px_rgb(28_26_23/0.1)]'

/** Figma 배치: (흐름 · 디자인) / (백 · 프론트) */
const ROOM_ORDER: RoleId[] = ['design', 'back', 'front']

export function MainBoardPage() {
  const [sheetOpen, setSheetOpen] = useState(false)
  const plan = usePlan()
  const me = useSession()?.user.role ?? 'front'

  return (
    <Page className="@4xl:h-full">
      {/* 제목 + 최종 마감 칩 · 요청 보내기 */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-[clamp(0px,2.2vh,24px)]">
        <div className="flex flex-wrap items-center gap-x-[11px] gap-y-2">
          <h1 className="text-[clamp(22px,1rem+1.2vw,28px)] leading-[1.35] font-bold tracking-[-0.025em] text-ink">메인보드</h1>
          <p className="rounded-xl bg-fill-2 px-2.5 py-[5px] text-xs font-medium text-ink">{deadlineChip(plan)}</p>
        </div>
        <Link
          to={`/requests/new?room=${me}`}
          className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2.5 text-[13px] leading-none font-semibold text-on-primary hover:brightness-125"
        >
          요청 보내기
        </Link>
      </header>

      <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-4 @4xl:grid-cols-2 @4xl:grid-rows-[repeat(2,minmax(0,1fr))]">
        <FlowCard onOpenSection={() => setSheetOpen(true)} />
        {ROOM_ORDER.map((role) => {
          const card = ROOM_CARDS.find((c) => c.role === role)
          return card ? <RoomCard key={role} card={card} /> : null
        })}
      </div>

      <SectionTodoSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </Page>
  )
}

/* ───────── 원정대 흐름 ───────── */

type StepKind = 'blocked' | 'progress' | 'done' | 'later'

/** 체크포인트 상태: 그 구간 카드 중 막힌 게 있으면 막힘 → 안 끝난 게 있으면 진행 중 → 다 끝났으면 완료 → 아직이면 예정 */
function stepKind(no: number, cards: readonly HandoffCard[]): StepKind {
  const mine = cards.filter((c) => c.checkpoint === no)
  const open = mine.filter(isOpen)
  if (open.some((c) => c.blocked)) return 'blocked'
  if (open.length > 0) return 'progress'
  if (mine.length > 0) return 'done'
  return 'later'
}

const STEP_TEXT: Record<StepKind, string> = { blocked: '막힘', progress: '진행 중', done: '완료', later: '예정' }
// Figma Route / Pin 설명: Head fill — 완료 summit / 막힘 blocked / 지금 text-on-dark / 예정 checkpoint
const PIN_HEAD: Record<StepKind, string> = {
  done: 'bg-summit text-ink',
  blocked: 'bg-blocked text-white',
  progress: 'border border-summit/20 bg-primary text-summit',
  later: 'bg-checkpoint text-ink',
}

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

function FlowCard({ onOpenSection }: { onOpenSection: () => void }) {
  const plan = usePlan()
  const cards = useRequests()
  const ranges = checkpointRanges(plan)
  // 기획안 §7-2 정렬: 막힘·마감 지남 → 마감 임박 → 확인 대기 → 나머지
  const urgent = sortByUrgency(cards.filter(isOpen)).slice(0, 2)
  const steps = plan.checkpoints.map((c, i) => ({ id: c.id, no: i + 1, name: c.name, kind: stepKind(i + 1, cards), range: ranges[i] }))
  const pts = routePoints(steps.length + 1)
  const summit = pts[pts.length - 1]
  const hasBlocked = steps.some((s) => s.kind === 'blocked')
  const end = deadlineText(plan)

  return (
    <section aria-labelledby="board-flow" className={`${CARD} px-[23px] pt-[22px] pb-[18px]`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="board-flow" className="text-[17px] leading-[1.35] font-bold tracking-[-0.025em] text-ink">
          원정대 흐름
        </h2>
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
                {s.no === SHEET_CHECKPOINT ? (
                  <button type="button" onClick={onOpenSection} aria-haspopup="dialog" className="rounded-full hover:ring-2 hover:ring-summit" title={`${s.name} · 할 일 추천 보기`}>
                    {head}
                    <span className="sr-only">{label} — 할 일 추천 열기</span>
                  </button>
                ) : (
                  <span title={label}>
                    {head}
                    <span className="sr-only">{label}</span>
                  </span>
                )}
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

      <ul aria-label="범례" className="m-0 mt-3 flex list-none items-center gap-3.5 self-end p-0 text-[11px] text-muted">
        {[
          ['bg-primary', '진행 중'],
          ['bg-summit', '완료'],
          ...(hasBlocked ? [['bg-blocked', '막힘']] : []),
        ].map(([dot, text]) => (
          <li key={text} className="flex items-center gap-[5px]">
            <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
            {text}
          </li>
        ))}
      </ul>

      {/* 지금 급한 일 (막힘 → 마감 임박 → 확인 대기) */}
      <ul aria-label="지금 확인할 일" className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
        {urgent.map((r) => {
          const due = dueState(r)
          const tone = r.blocked ? 'blocked' : due === 'today' || due === 'overdue' ? 'due' : 'progress'
          const right = r.blocked ? `${blockedDays(r)}일째 막힘` : due === 'today' ? `오늘 ${dueShort(r.due).replace(/^오늘\s*/, '')}` : statusText(r)
          return (
            <li key={r.id}>
              <Link to={`/requests/${r.id}`} className="flex items-center justify-between gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-3 hover:bg-fill-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden className={`size-2 shrink-0 rounded-full ${tone === 'blocked' ? 'bg-danger' : tone === 'due' ? 'bg-due' : 'bg-primary'}`} />
                  <span className="truncate text-sm leading-[1.35] font-semibold text-ink">{r.title}</span>
                  <span className="shrink-0 text-xs text-muted">{routeText(r)}</span>
                </span>
                <span className={`shrink-0 text-xs font-semibold ${tone === 'blocked' ? 'text-danger' : tone === 'due' ? 'text-due' : 'text-muted'}`}>{right}</span>
              </Link>
            </li>
          )
        })}
        {urgent.length === 0 && <li className="px-1 text-xs text-muted">지금 주고받는 일이 없어요. 모두 확인까지 끝났어요.</li>}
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

function RoomCard({ card }: { card: RoomCardData }) {
  const soon = useSoon()
  // 보낼 자료 / 받을 자료: 아직 확인이 안 끝난 넘겨주기 카드 수 (기획안 §7-1)
  const open = useRequests().filter(isOpen)
  const send = open.filter((c) => c.fromRole === card.role).length
  const receive = open.filter((c) => c.toRole === card.role).length
  const role = ROLE[card.role]
  const headingId = `board-room-${card.role}`

  return (
    <section aria-labelledby={headingId} className={`${CARD} gap-4 px-6 py-[22px]`}>
      {/* 방 이름 › → 그 방으로 */}
      <h2 id={headingId} className="leading-[1.35]">
        <Link to={role.path} className="inline-flex items-end gap-1 rounded hover:underline">
          <span className="text-lg font-semibold tracking-[-0.025em] text-ink">{role.label}</span>
          <span aria-hidden className="text-xl font-medium text-muted">
            ›
          </span>
          <span className="sr-only"> 방으로 · 새 메시지 {card.newMessages}개</span>
        </Link>
      </h2>

      {/* AI 진행 요약 */}
      <p className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-[13px] leading-[1.35] font-medium ${AI_BOX[card.role]}`}>
        <span className="shrink-0 rounded-lg bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink">AI</span>
        <span className="min-w-0 truncate">{card.aiSummary}</span>
      </p>

      {/* 가장 최근 자료 (연결할 주소가 아직 없어요) */}
      <button type="button" onClick={soon(`${card.latestLink.title} 열기`)} className="flex w-full items-center gap-2 rounded-xl border border-line py-2 pr-3 pl-2 text-left hover:bg-fill">
        <MiniThumb />
        <span className="shrink-0 rounded-lg bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink uppercase">{card.latestLink.kind}</span>
        <span className="min-w-0 truncate text-[13px] font-medium text-ink">{card.latestLink.title}</span>
        <span aria-hidden className="text-xs font-medium text-muted">
          ↗
        </span>
      </button>

      {/* 마지막 메시지 */}
      <div className="flex flex-col gap-[3px]">
        <p className="flex flex-wrap items-center gap-x-1.5">
          <span className="text-[13px] font-semibold text-ink">{card.lastMessage.title}</span>
          <span className="text-xs text-muted">{card.lastMessage.when}</span>
        </p>
        <p className="line-clamp-2 text-sm leading-[1.35] break-keep whitespace-pre-line text-ink" title={card.lastMessage.lines.join(' ')}>
          {card.lastMessage.lines.join('\n')}
        </p>
      </div>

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
