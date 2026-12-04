// Figma 최종 · 오름 "시작하기/default · warm" (1191:8741) — 마감일·역할·기획안을 넣고 "루트 생성하기".
//  - 왼쪽: "일정"(마감일, 역할) + 어두운 "루트 생성" 카드(기획안 · 인원 · 기한 요약 + 루트 생성하기)
//  - 오른쪽: "기획안" — 넣은 기획안(파일/링크/직접 입력)을 문서로 보여 줘요. "바꾸기"로 다른 기획안을 넣어요
//  - 마감일·역할은 planStore 에 저장돼서 추천 루트 화면의 "정상" 날짜에도 그대로 쓰이고, 새로고침해도 남아요.
//  - "루트 생성하기": 기획안 파일을 올리고(api.files.uploadPlan) AI 추천 루트를 받아(api.route.recommend) 추천 루트로 이동.
//    목업 모드에서는 서버 없이 기본 체크포인트가 바로 나오고, 같은 기획안으로 이미 만든 루트(고쳐 둔 것 포함)는 다시 만들지 않아요.
import * as Popover from '@radix-ui/react-popover'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api'
import { errorMessage } from '@/api/http'
import type { PlanFile, PlanSource } from '@/api/types'
import { MAX_HOURS, deadlineInHours, deadlineText, defaultDeadline, isDeadlinePast, isRouteFor, recommendRoute, updatePlan, usePlan, type PlanRole } from '@/data/planStore'
import { GlassPanel, PageHeader, Segmented } from '@/ui'
import { DeadlineFields } from './DeadlinePicker'
import { useToast } from '@/ui/toast'

const UNITS = [
  { value: 'day', label: '일 단위' },
  { value: 'hour', label: '시간 단위' },
] as const
const SOURCES = [
  { value: 'file', label: '파일' },
  { value: 'link', label: '링크' },
  { value: 'text', label: '직접 입력' },
] as const
type Source = (typeof SOURCES)[number]['value']

/** 기획안 패널 맨 위 한 줄 (Figma: 파일 칩 — 높이 44 · 둥근 12 · 회색 칸). 넣기 · 보기 모두 같은 자리 · 같은 크기 */
const CHIP_ROW = 'flex min-h-11 items-center justify-between gap-3 rounded-[12px] bg-fill px-3.5 py-1.5'
const FIELD = 'rounded-[10px] border border-line bg-transparent px-3.5 py-[11px] text-ink outline-none focus-visible:border-summit'
const POP = 'z-50 rounded-2xl border border-line bg-surface p-3 shadow-[0_16px_40px_rgba(0,0,0,0.5)] outline-none'
const STEP_BTN = 'flex size-8 items-center justify-center rounded-lg border border-line text-base text-ink hover:bg-fill-3 disabled:opacity-30'

/** 고른 기획안 파일 (미리보기용 주소 포함) */
interface PickedFile {
  name: string
  pages: number | null
  /** 브라우저 안에서만 쓰는 임시 주소 — 파일은 어디에도 올라가지 않아요 */
  url?: string
  kind?: 'pdf' | 'image' | 'text' | 'other'
  text?: string
}

export function StartPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const plan = usePlan()
  const deadline = deadlineText(plan)
  const fileRef = useRef<HTMLInputElement>(null)

  const [source, setSource] = useState<Source>('file')
  // 처음에는 기획안이 비어 있어요 → 오른쪽 문서 칸에 "아직 기획 문서가 없어요"
  const [file, setFile] = useState<PickedFile | null>(null)
  const [link, setLink] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // 고른 파일 원본(올릴 때 씀)과 올린 결과. 예시 파일은 원본이 없어 이름만 보냄
  const rawFile = useRef<File | null>(null)
  const uploaded = useRef<PlanFile | null>(null)

  // 마감이 이미 지났으면(어제 고른 값 · 예전 기본값) 지금 기준 기본값으로 다시 맞춰요 — 지난 시각은 고를 수도 없어요
  useEffect(() => {
    if (!isDeadlinePast(plan)) return
    updatePlan(plan.unit === 'hour' ? deadlineInHours(plan.hours ?? 48) : defaultDeadline())
  }, [plan])

  // 임시 주소는 다 쓰면 정리
  useEffect(() => () => void (file?.url && URL.revokeObjectURL(file.url)), [file?.url])

  const ext = file ? (file.name.split('.').pop() ?? 'FILE').toUpperCase().slice(0, 4) : ''
  const totalPeople = plan.roles.reduce((n, r) => n + r.people, 0)

  const pickFile = async (f: File) => {
    const kind: PickedFile['kind'] = f.type === 'application/pdf' ? 'pdf' : f.type.startsWith('image/') ? 'image' : f.type.startsWith('text/') || /\.(md|txt)$/i.test(f.name) ? 'text' : 'other'
    const next: PickedFile = { name: f.name, pages: null, kind }
    if (kind === 'text') next.text = (await f.text()).slice(0, 20000)
    else if (kind !== 'other') next.url = URL.createObjectURL(f)
    rawFile.current = f
    uploaded.current = null
    setFile(next)
    toast(`${f.name} 으로 바꿨어요`)
  }

  /** 지금 넣은 기획안을 서버에 보낼 모양으로. 새로 고른 파일은 먼저 올림 */
  const planSource = async (): Promise<PlanSource> => {
    if (source === 'link') return { type: 'link', url: link.trim() }
    if (source === 'text') return { type: 'text', text: text.trim() }
    if (rawFile.current && !uploaded.current) {
      const saved = await api.files.uploadPlan(rawFile.current)
      uploaded.current = saved
      if (saved.pages !== null) setFile((cur) => (cur ? { ...cur, pages: saved.pages } : cur))
    }
    return { type: 'file', name: file?.name ?? '', ...(uploaded.current ? { fileId: uploaded.current.id } : {}) }
  }

  const submit = async () => {
    if (busy) return
    // 간단한 확인: 마감이 지났거나 기획안이 비어 있으면 알려 줌
    if (plan.unit === 'day') {
      if (deadline.daysLeft === null) return setError('마감 날짜를 골라 주세요.')
      if (deadline.daysLeft < 0) return setError('마감일이 이미 지났어요. 오늘 이후 날짜로 골라 주세요.')
    } else if (deadline.hoursLeft === null || deadline.hoursLeft <= 0) {
      return setError('마감 시간이 지났어요. 남은 시간을 다시 넣어 주세요.')
    }
    if (totalPeople === 0) return setError('역할에 사람이 한 명 이상 있어야 해요.')
    if (source === 'file' && !file) return setError('기획안 파일을 올리거나, 링크 · 직접 입력으로 넣어 주세요.')
    if (source === 'link' && !/^https?:\/\/\S+\.\S+/.test(link.trim())) return setError('기획안 링크를 https:// 로 시작하는 주소로 넣어 주세요.')
    if (source === 'text' && text.trim().length < 10) return setError('기획 내용을 10자 이상 적어 주세요.')
    setError('')
    setBusy(true)
    try {
      const from = await planSource()
      // 같은 기획안으로 이미 만든 루트가 있으면(직접 고친 것 포함) 그대로 두고, 아니면 새로 추천받음
      if (!isRouteFor(from)) {
        const checkpoints = await recommendRoute(from)
        toast(`기획안으로 체크포인트 ${checkpoints.length}개짜리 루트를 만들었어요`)
      }
      navigate('/start/route')
    } catch (e) {
      setError(`루트를 만들지 못했어요. ${errorMessage(e)}`)
    } finally {
      setBusy(false)
    }
  }

  // 루트 생성 카드의 요약 (Figma: 기획안 · 인원 · 기한)
  const planLabel =
    source === 'file' ? (file?.name ?? '아직 없어요') : source === 'link' ? link.trim() || '아직 없어요' : text.trim() ? `직접 입력 · ${text.trim().length}자` : '아직 없어요'
  const peopleLabel = `${totalPeople}명${plan.roles.filter((r) => r.people > 0).length ? ` · ${plan.roles.filter((r) => r.people > 0).map((r) => `${r.label} ${r.people}`).join(' · ')}` : ''}`
  const [, mm = '', dd = ''] = plan.date.split('-')
  const dueLabel =
    plan.unit === 'hour'
      ? `${deadline.hoursLeft ?? '-'}시간 안에`
      : deadline.daysLeft === null
        ? '날짜를 골라 주세요'
        : `${Number(mm)}월 ${Number(dd)}일(${deadline.weekday}) ${plan.time}까지 · ${deadline.daysLeft}일`

  return (
    <div className="grid min-h-full w-full grid-cols-1 gap-x-6 px-(--gutter) pt-(--page-top) pb-[26px] @4xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
      <div className="@4xl:col-span-2">
        <PageHeader title="시작하기" sub="기획안을 기반으로 우리 원정대의 프로젝트 완주길을 만들어요." />
      </div>

      {/* 왼쪽: 일정 + 루트 생성 */}
      <form
        noValidate
        className="mt-[clamp(18px,3.4vh,32px)] flex min-w-0 flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {/* 일정: 마감일 · 역할 */}
        <GlassPanel className="flex flex-col gap-3.5 p-[22px]">
          <h2 className="text-base font-bold text-ink">일정</h2>

          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13px] font-medium text-muted">마감일</h3>
            <Segmented
              label="마감 단위"
              options={UNITS}
              value={plan.unit}
              onChange={(unit) => {
                if (unit === plan.unit) return
                // 시간 단위로 바꾸면 지금 남은 시간(없으면 48시간)으로 시작
                const h = deadline.hoursLeft
                updatePlan(unit === 'hour' ? { unit, ...deadlineInHours(plan.hours ?? (h && h > 0 ? Math.min(h, MAX_HOURS) : 48)) } : { unit })
              }}
            />
          </div>
          {/* 일 단위: 날짜(달력) · 시각 모두 바꿀 수 있어요 / 시간 단위: 몇 시간 남았는지만 넣어요 */}
          <DeadlineFields plan={plan} />

          <h3 className="text-[13px] font-medium text-muted">
            역할 <span className="sr-only">(모두 {totalPeople}명)</span>
          </h3>
          <ul className="flex flex-wrap items-center gap-2">
            {plan.roles.map((r) => (
              <li key={r.id}>
                <RoleEditor role={r} />
              </li>
            ))}
            <li>
              <AddRole />
            </li>
          </ul>
        </GlassPanel>

        {/* 루트 생성 — Figma: 어두운 카드 안에 흰 요약 칸 */}
        <section
          aria-labelledby="route-make-title"
          className="theme-dark flex flex-col gap-3 rounded-[28px] p-2 pt-5"
          style={{ backgroundImage: 'radial-gradient(90% 80% at 50% 0%, rgb(140 128 119 / 0.42), rgb(140 128 119 / 0) 70%), linear-gradient(180deg, #24201d 0%, #1b1816 100%)' }}
        >
          <div className="flex flex-col gap-1 px-3.5">
            <h2 id="route-make-title" className="text-base font-bold text-ink">
              루트 생성
            </h2>
            <p className="text-xs text-muted">아래 세 가지를 바탕으로 단계별 개발 일정과 역할 간 넘겨주기 흐름을 만들어요.</p>
          </div>
          <div className="flex flex-col gap-3 rounded-[22px] bg-white p-[18px] text-[#1c1a18]">
            <dl className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
              <dt className="text-[#857e77]">기획안</dt>
              <dd className="truncate font-semibold">{planLabel}</dd>
              <dt className="text-[#857e77]">인원</dt>
              <dd className="font-semibold">{peopleLabel}</dd>
              <dt className="text-[#857e77]">기한</dt>
              <dd className="font-semibold">{dueLabel}</dd>
            </dl>
            <hr className="border-[#ece8e3]" />
            <button
              type="submit"
              disabled={busy}
              aria-busy={busy || undefined}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#3a3532] px-6 py-3.5 text-[15px] leading-none font-semibold text-white transition hover:brightness-125 disabled:opacity-50"
            >
              {busy ? '루트 만드는 중…' : '루트 생성하기'}
              {!busy && <span aria-hidden>→</span>}
            </button>
            <p role="alert" className="text-center text-[13px] font-medium text-blocked empty:hidden">
              {error}
            </p>
            <p className="text-center text-xs text-[#857e77]">생성 후 메인보드에서 단계와 담당을 직접 고칠 수 있어요.</p>
          </div>
        </section>
      </form>

      {/* 오른쪽: 기획안 */}
      <PlanPanel
        source={source}
        onSource={setSource}
        file={file}
        ext={ext}
        link={link}
        onLink={setLink}
        text={text}
        onText={setText}
        onFileText={(t) => setFile((cur) => (cur ? { ...cur, text: t } : cur))}
        onPickFile={() => fileRef.current?.click()}
      />
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.md,.txt,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="기획안 파일 고르기"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void pickFile(f)
          e.target.value = ''
        }}
      />
    </div>
  )
}

/** 역할 아이콘 (Figma: 디자인 ✎ · 프론트 </> · 백 서버 · 직접 만든 역할 📋) */
function RoleIcon({ role }: { role?: PlanRole['role'] }) {
  const common = { 'aria-hidden': true, width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: 'shrink-0' }
  if (role === 'design')
    return (
      <svg {...common}>
        <path d="M9.6 2.2l2.2 2.2-7 7H2.6V9.2z" />
        <path d="M8.3 3.5l2.2 2.2" />
      </svg>
    )
  if (role === 'front')
    return (
      <svg {...common}>
        <rect x="1.6" y="2.4" width="10.8" height="9.2" rx="1.6" />
        <path d="M1.6 5h10.8M5.6 7.4 4.4 8.6l1.2 1.2M8.4 7.4l1.2 1.2-1.2 1.2" />
      </svg>
    )
  if (role === 'back')
    return (
      <svg {...common}>
        <rect x="1.8" y="2.2" width="10.4" height="4" rx="1.2" />
        <rect x="1.8" y="7.8" width="10.4" height="4" rx="1.2" />
        <path d="M4.2 4.2h.01M4.2 9.8h.01" strokeWidth="2" />
      </svg>
    )
  return (
    <svg {...common}>
      <rect x="2.6" y="2.4" width="8.8" height="10" rx="1.4" />
      <path d="M5.2 1.6h3.6v1.8H5.2zM5 6.6h4M5 9h3" />
    </svg>
  )
}

const ROLE_CHIP: Record<string, string> = {
  design: 'bg-role-design-bg text-role-design',
  front: 'bg-role-front-bg text-role-front',
  back: 'bg-role-back-bg text-role-back',
  custom: 'border border-[#e2b48f] bg-[#f8e9dc] text-[#9a5a2c]',
}

/** 역할 칩: 누르면 인원을 − / + 로 바꾸거나 역할을 뺄 수 있어요 */
function RoleEditor({ role }: { role: PlanRole }) {
  const setPeople = (people: number) => updatePlan((p) => ({ roles: p.roles.map((r) => (r.id === role.id ? { ...r, people: Math.min(20, Math.max(0, people)) } : r)) }))
  const builtIn = role.role
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`${role.label} ${role.people}명, 인원 바꾸기`}
        className={`inline-flex items-center gap-1.5 rounded-[14px] px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap hover:brightness-125 ${ROLE_CHIP[builtIn ?? 'custom']}`}
      >
        <RoleIcon role={builtIn} />
        {role.label} {role.people}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} className={`${POP} flex flex-col gap-3`}>
          <p className="text-[13px] font-semibold text-ink">{role.label} 인원</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPeople(role.people - 1)} disabled={role.people <= 0} aria-label="한 명 줄이기" className={STEP_BTN}>
              −
            </button>
            <output aria-live="polite" className="w-12 text-center font-mono text-sm font-medium text-ink">
              {role.people}명
            </output>
            <button type="button" onClick={() => setPeople(role.people + 1)} disabled={role.people >= 20} aria-label="한 명 늘리기" className={STEP_BTN}>
              +
            </button>
          </div>
          {!builtIn && (
            <button type="button" onClick={() => updatePlan((p) => ({ roles: p.roles.filter((r) => r.id !== role.id) }))} className="self-start text-xs font-medium text-blocked hover:underline">
              이 역할 빼기
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** 역할 추가에서 고를 수 있는 역할 (Figma: 기획·PM · QA · 데이터 · 마케팅) — 칩 글자 / 저장할 이름 */
const ROLE_PRESETS = [
  { chip: '기획·PM', label: '기획' },
  { chip: 'QA', label: 'QA' },
  { chip: '데이터', label: '데이터' },
  { chip: '마케팅', label: '마케팅' },
]
const PRESET_CHIP = 'rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition'

/** + 역할 추가 (Figma 최종 "역할 추가 (열림)"): 역할 고르기(또는 직접 입력) + 인원 → 역할 추가 */
function AddRole() {
  const plan = usePlan()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string>(ROLE_PRESETS[0].label)
  const [custom, setCustom] = useState<string | null>(null)
  const [people, setPeople] = useState(1)
  const has = (label: string) => plan.roles.some((r) => r.label === label)
  const label = (custom ?? picked).trim()
  const reset = () => {
    setPicked(ROLE_PRESETS.find((r) => !has(r.label))?.label ?? '')
    setCustom(null)
    setPeople(1)
  }
  const add = () => {
    if (!label || has(label)) return
    updatePlan((p) => ({ roles: [...p.roles, { id: `r${Date.now().toString(36)}`, label, people }] }))
    toast(`${label} ${people}명을 추가했어요. 루트에 반영돼요.`)
    setOpen(false)
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        if (v) reset()
        setOpen(v)
      }}
    >
      <Popover.Trigger className="rounded-full border border-dashed border-line px-3 py-1.5 text-[13px] font-medium text-muted hover:border-ink/40 hover:text-ink data-[state=open]:border-solid data-[state=open]:border-ink data-[state=open]:text-ink">
        + 역할 추가
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} collisionPadding={12} className="z-50 w-[316px] max-w-[calc(100vw-24px)] rounded-[22px] border border-line bg-surface p-[18px] shadow-[0_16px_40px_rgba(0,0,0,0.18)] outline-none">
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              e.stopPropagation()
              add()
            }}
          >
            <div className="flex flex-col gap-1">
              <p className="text-sm font-bold text-ink">역할 추가</p>
              <p className="text-xs leading-relaxed text-muted">루트를 짤 때 필요한 역할과 인원만 정해요. 팀원 초대는 나중에 해도 돼요.</p>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-xs font-medium text-muted">역할</legend>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_PRESETS.map((r) => {
                  const added = has(r.label)
                  const on = custom === null && picked === r.label
                  return (
                    <button
                      key={r.label}
                      type="button"
                      aria-pressed={on}
                      disabled={added}
                      onClick={() => {
                        setPicked(r.label)
                        setCustom(null)
                      }}
                      className={`${PRESET_CHIP} ${on ? 'bg-primary text-on-primary' : 'bg-fill-2 text-ink hover:bg-fill-3'} disabled:bg-fill disabled:text-muted/60`}
                    >
                      {r.chip}
                      {added && <span className="ml-1 text-[11px] font-medium">추가됨</span>}
                    </button>
                  )
                })}
                {plan.roles
                  .filter((r) => r.role)
                  .map((r) => (
                    <span key={r.id} className={`${PRESET_CHIP} bg-fill text-muted/60`}>
                      {r.label} <span className="text-[11px] font-medium">추가됨</span>
                    </span>
                  ))}
              </div>
              {custom === null ? (
                <button type="button" onClick={() => setCustom('')} className={`${PRESET_CHIP} self-start border border-dashed border-line text-muted hover:text-ink`}>
                  + 직접 입력
                </button>
              ) : (
                <label>
                  <span className="sr-only">새 역할 이름</span>
                  <input
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                    maxLength={10}
                    placeholder="예: 기획, QA"
                    // eslint-disable-next-line jsx-a11y/no-autofocus -- "+ 직접 입력"을 누른 바로 그 자리에서 적도록
                    autoFocus
                    className={`${FIELD} w-full py-2 text-[13px] placeholder:text-muted`}
                  />
                </label>
              )}
            </fieldset>

            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted">인원</p>
              <div className="flex items-center justify-between rounded-full bg-fill-2 p-1">
                <button type="button" onClick={() => setPeople((n) => Math.max(1, n - 1))} disabled={people <= 1} aria-label="한 명 줄이기" className="flex size-8 items-center justify-center rounded-full bg-surface text-base text-ink disabled:opacity-40">
                  −
                </button>
                <output aria-live="polite" className="font-mono text-sm font-semibold text-ink">
                  {people}
                  <span className="ml-0.5 font-sans text-xs font-medium text-muted">명</span>
                </output>
                <button type="button" onClick={() => setPeople((n) => Math.min(20, n + 1))} disabled={people >= 20} aria-label="한 명 늘리기" className="flex size-8 items-center justify-center rounded-full bg-primary text-base text-on-primary disabled:opacity-40">
                  +
                </button>
              </div>
              <p className="text-[11px] text-muted">인원 수는 단계별 작업량을 나눌 때 쓰여요.</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-line px-4 py-2.5 text-[13px] font-semibold text-ink hover:bg-fill-2">
                취소
              </button>
              <button type="submit" disabled={!label || has(label)} className="rounded-full bg-primary px-4 py-2.5 text-[13px] font-semibold text-on-primary hover:brightness-125 disabled:opacity-40">
                역할 추가
              </button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** 오른쪽 "기획안" 패널 (Figma: 파일 칩 + 문서).
 *  - 기획안이 있으면: [MD 파일이름 · N개 섹션 · 바꾸기] + 문서 내용 (마크다운은 제목 · 목록 · 인용으로 보여 줘요)
 *  - 없거나 "바꾸기"를 누르면: 파일 · 링크 · 직접 입력 중 골라서 넣기 */
function PlanPanel({
  source,
  onSource,
  file,
  ext,
  link,
  onLink,
  text,
  onText,
  onFileText,
  onPickFile,
}: {
  source: Source
  onSource: (s: Source) => void
  file: PickedFile | null
  ext: string
  link: string
  onLink: (v: string) => void
  text: string
  onText: (t: string) => void
  onFileText: (t: string) => void
  onPickFile: () => void
}) {
  const empty = source === 'text' ? !text.trim() : source === 'link' ? !link.trim() : !file
  const [changing, setChanging] = useState(false)
  const editing = changing || empty
  const sections = (md: string) => (md.match(/^#{2}\s/gm) ?? []).length
  const meta =
    source === 'file' && file
      ? file.kind === 'text' && file.text
        ? sections(file.text) > 0
          ? `${sections(file.text)}개 섹션`
          : `${file.text.length}자`
        : file.pages !== null
          ? `${file.pages}쪽`
          : ''
      : source === 'text'
        ? sections(text) > 0
          ? `${sections(text)}개 섹션`
          : `${text.trim().length}자`
        : '링크'
  const chipName = source === 'file' ? (file?.name ?? '') : source === 'link' ? link.trim() : '직접 입력한 기획안'
  const chipExt = source === 'file' ? ext : source === 'link' ? 'URL' : 'TXT'

  return (
    <GlassPanel className="mt-[clamp(18px,3.4vh,32px)] flex h-[clamp(480px,calc(100dvh-170px),760px)] min-w-0 flex-col gap-3.5 overflow-hidden px-[22px] pt-[22px]">
      <h2 className="text-base font-bold text-ink">기획안</h2>

      {editing ? (
        // 넣기 · 바꾸기
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 pb-[18px]">
          <div className={CHIP_ROW}>
            <Segmented label="기획안 넣는 방법" options={SOURCES} value={source} onChange={onSource} />
            {!empty && (
              <button type="button" onClick={() => setChanging(false)} className="shrink-0 rounded text-xs font-semibold text-ink hover:underline">
                완료
              </button>
            )}
          </div>
          {source === 'file' && (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-[12px] border border-dashed border-line px-6 text-center">
              <svg aria-hidden width="40" height="48" viewBox="0 0 40 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="text-muted/60">
                <path d="M6 3h19l9 9v31a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                <path d="M25 3v9h9M11 22h18M11 29h18M11 36h11" strokeLinecap="round" />
              </svg>
              <p className="text-base font-bold text-ink">{file ? file.name : '기획안 파일을 올려 주세요'}</p>
              <p className="text-[13px] text-muted">PDF · 이미지 · 텍스트(.md, .txt) 파일</p>
              <button type="button" onClick={onPickFile} className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-on-primary hover:brightness-125">
                {file ? '다른 파일 고르기' : '파일 올리기'}
              </button>
            </div>
          )}
          {source === 'link' && (
            <label className="flex min-h-0 flex-1 flex-col gap-1.5 rounded-[12px] border border-dashed border-line p-5">
              <span className="text-[13px] font-medium text-muted">기획안 링크</span>
              <input type="url" value={link} onFocus={() => setChanging(true)} onChange={(e) => onLink(e.target.value)} placeholder="https://  노션 · 구글 문서 링크를 붙여 넣어 주세요" className={`${FIELD} w-full text-sm placeholder:text-muted`} />
            </label>
          )}
          {source === 'text' && (
            <label className="flex min-h-0 flex-1 flex-col">
              <span className="sr-only">기획안 직접 입력</span>
              <textarea
                value={text}
                // 적기 시작하면 '완료'를 누를 때까지 입력칸 그대로 (첫 글자에 문서 보기로 바뀌지 않게)
                onFocus={() => setChanging(true)}
                onChange={(e) => onText(e.target.value)}
                placeholder={'기획 내용을 적어 주세요\n\n예) ## 1. 한 줄 정의  ## 2. 문제  ## 3. 대상 사용자'}
                className="min-h-[240px] w-full flex-1 resize-none rounded-[12px] border border-line bg-white p-5 text-sm leading-relaxed text-ink outline-none placeholder:text-muted focus-visible:border-ink/40"
              />
              <span className="mt-1 block text-right font-mono text-[11px] text-muted">{text.length}자</span>
            </label>
          )}
        </div>
      ) : (
        <>
          {/* 파일 칩: [MD] 협업웹_기획안_v3.md · 4개 섹션 · 바꾸기 */}
          <div className={CHIP_ROW}>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 rounded-md bg-[#f6e3d6] px-1.5 py-[3px] font-mono text-[10px] leading-none font-semibold tracking-[0.4px] text-[#a0522d]">{chipExt}</span>
              <span className="truncate text-sm font-medium text-ink">{chipName}</span>
              {meta && <span className="shrink-0 text-xs text-muted">{meta}</span>}
            </div>
            <button type="button" onClick={() => setChanging(true)} className="shrink-0 rounded text-xs font-medium text-muted hover:text-ink">
              바꾸기
            </button>
          </div>

          {/* 문서는 패널 안에서만 스크롤 */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 스크롤 영역은 키보드로 스크롤할 수 있어야 해요 */}
          <div className="min-h-0 w-full flex-1 overflow-y-auto pb-[18px]" tabIndex={0} role="region" aria-label="기획안 내용">
            {source === 'text' ? (
              <Doc text={text} />
            ) : source === 'link' ? (
              <Paper>
                링크로 연결한 기획안이에요.{'\n\n'}
                <a href={link} target="_blank" rel="noreferrer noopener" className="font-semibold break-all text-[#2f5fd0] underline">
                  {link}
                </a>
                {'\n\n'}새 창에서 열어 볼 수 있어요. (문서 내용 불러오기는 서버 연결 뒤에 가능 · "바꾸기 → 직접 입력"으로 내용을 적을 수 있어요)
              </Paper>
            ) : file?.kind === 'pdf' && file.url ? (
              <iframe src={file.url} title={`${file.name} 미리보기`} className="h-full min-h-[480px] w-full rounded-[10px] bg-white" />
            ) : file?.kind === 'image' && file.url ? (
              <img src={file.url} alt={`${file.name} 미리보기`} className="mx-auto h-auto w-full max-w-[539px] rounded-[10px]" />
            ) : file?.kind === 'text' ? (
              <Doc text={file.text ?? ''} onChange={onFileText} />
            ) : (
              <Paper>{`${file?.name ?? ''}\n\n이 형식은 미리보기를 지원하지 않아요. (PDF · 이미지 · 텍스트 파일은 바로 볼 수 있어요)`}</Paper>
            )}
          </div>
        </>
      )}
    </GlassPanel>
  )
}

/** 마크다운 기획안을 문서처럼 (Figma: 큰 제목 · 섹션 제목 · 목록 · 인용 · 굵게). HTML 로 넣지 않고 글자로만 그려서 안전해요 */
function Doc({ text }: { text: string; onChange?: (t: string) => void }) {
  const inline = (line: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      ) : (
        part
      ),
    )
  const blocks: ReactNode[] = []
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd()
    if (!line.trim()) return
    if (/^#\s/.test(line)) blocks.push(<h3 key={i} className="mt-1 text-xl font-bold tracking-[-0.02em] text-ink">{inline(line.slice(2))}</h3>)
    else if (/^##\s/.test(line)) blocks.push(<h4 key={i} className="mt-6 border-t border-line pt-6 text-base font-bold text-ink first:mt-0 first:border-0 first:pt-0">{inline(line.slice(3))}</h4>)
    else if (/^###\s/.test(line)) blocks.push(<h5 key={i} className="mt-3 text-sm font-bold text-ink">{inline(line.slice(4))}</h5>)
    else if (/^>\s?/.test(line)) blocks.push(<blockquote key={i} className="border-l-2 border-line pl-3 text-[13px] leading-relaxed text-ink">{inline(line.replace(/^>\s?/, ''))}</blockquote>)
    else if (/^\s*[-*]\s/.test(line)) {
      const depth = Math.min(2, Math.floor((line.match(/^\s*/)?.[0].length ?? 0) / 2))
      blocks.push(
        <p key={i} className="relative text-[13px] leading-relaxed text-ink" style={{ paddingLeft: 16 + depth * 18 }}>
          <span aria-hidden className="absolute" style={{ left: 4 + depth * 18 }}>
            •
          </span>
          {inline(line.replace(/^\s*[-*]\s/, ''))}
        </p>,
      )
    } else blocks.push(<p key={i} className="text-[13px] leading-relaxed text-ink">{inline(line)}</p>)
  })
  return <article className="mx-auto flex w-full max-w-[640px] flex-col gap-2 pr-2">{blocks}</article>
}

/** 흰 종이 모양 (글자 기획안 미리보기) */
function Paper({ children }: { children: ReactNode }) {
  return <div className="mx-auto min-h-full w-full max-w-[539px] rounded-[10px] bg-white p-6 text-sm leading-relaxed whitespace-pre-wrap text-ink">{children}</div>
}