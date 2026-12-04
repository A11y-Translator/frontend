// Figma 최종 · "시작하기/default · warm · 날짜 선택 (열림)" (1191:8980) — 최종 마감 칸 + 날짜 고르기 팝업.
//  - 일 단위: [📅 2026. 12. 03 (목) ⌃]  [🕒 18:00 ⌄]  15일 남음
//      · 날짜 칸 → 달력 팝업 (연·월 고르기, 공휴일 빨간 점, 마감 시간 시·분, 오늘 · 취소 · 적용, 방향키 이동)
//      · 시간 칸 → 시·분 고르기 팝업 (바로 적용)
//  - 시간 단위: [ 48 ] 시간 안에  ·  48시간 남음   (지금부터 몇 시간 뒤가 마감인지 숫자만 넣어요)
// 값은 planStore 에 저장돼서 메인보드 칩 · 추천 루트의 "정상" 날짜에도 그대로 쓰여요.
import * as Popover from '@radix-ui/react-popover'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { MAX_HOURS, deadlineInHours, deadlineText, earliestDeadline, leftText, toISODate, updatePlan, type Plan } from '@/data/planStore'
import iconCalendar from '@/assets/date/icon-calendar.svg'
import iconChevronUp from '@/assets/date/icon-chevron-up.svg'
import iconChevronDown from '@/assets/date/icon-chevron-down.svg'
import iconClock from '@/assets/date/icon-clock.svg'
import prevMonth from '@/assets/date/prev-month.svg'
import nextMonth from '@/assets/date/next-month.svg'
import selectChevron from '@/assets/date/select-chevron.svg'
import holidayDot from '@/assets/date/holiday-dot.svg'
import selectedDot from '@/assets/date/selected-dot.svg'
import legendHoliday from '@/assets/date/legend-holiday.svg'
import iconToday from '@/assets/date/icon-today.svg'
import iconKeyboard from '@/assets/date/icon-keyboard.svg'

const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = ['00', '10', '20', '30', '40', '50']

/** 공휴일 (양력 고정 공휴일만 — 음력 공휴일은 서버가 붙으면 받아 와요) */
const HOLIDAYS = new Set(['01-01', '03-01', '05-05', '06-06', '08-15', '10-03', '10-09', '12-25'])
const isHoliday = (d: Date) => HOLIDAYS.has(`${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const startOfToday = () => {
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  return t
}
const parseDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? startOfToday() : d
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** 그 날짜에 고를 수 있는 가장 이른 시 · 분 — 가장 이른 마감일(보통 오늘)이면 지금 이후, 그 뒤 날짜는 00:00 */
function minTimeOn(date: Date, earliest: Date) {
  return sameDay(date, earliest) ? { h: earliest.getHours(), m: earliest.getMinutes() } : { h: 0, m: 0 }
}
/** 시 · 분이 그날 고를 수 있는 시각보다 이르면 가장 이른 시각으로 */
function clampTime(hh: string, mm: string, min: { h: number; m: number }): [string, string] {
  const h = Number(hh)
  const m = Number(mm)
  return h < min.h || (h === min.h && m < min.m) ? [pad2(min.h), pad2(min.m)] : [hh, mm]
}
/** 시 · 분 고르기 칸의 보기 (지난 시각은 못 고르게) */
function timeOptions(hh: string, mm: string, min: { h: number; m: number }) {
  const minutes = MINUTES.includes(mm) ? MINUTES : [...MINUTES, mm].sort()
  return {
    hours: HOURS.map((h) => ({ value: h, label: h, disabled: Number(h) < min.h })),
    minutes: minutes.map((m) => ({ value: m, label: m, disabled: Number(hh) === min.h && Number(m) < min.m })),
  }
}

/** 그 달 달력에 들어갈 날짜들 (앞뒤 달 포함 · 주 단위) */
function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  const last = new Date(year, month + 1, 0)
  const weeks = Math.ceil((first.getDay() + last.getDate()) / 7)
  return Array.from({ length: weeks * 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
}

// 공통 모양 (Figma 값)
const FIELD = 'inline-flex h-[41px] items-center gap-2 rounded-xl py-2.5 pr-2.5 pl-3 text-sm font-medium text-ink'
const SELECT_WRAP = 'relative inline-flex h-9 items-center rounded-xl bg-canvas'
const SELECT = 'h-9 cursor-pointer appearance-none rounded-xl bg-transparent pr-7 pl-3 text-[13px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-focus'

/** 칩 모양 <select> (연도 · 월 · 시 · 분) */
function ChipSelect({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string; disabled?: boolean }[]; onChange: (v: string) => void }) {
  return (
    <span className={SELECT_WRAP}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={SELECT}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <img src={selectChevron} alt="" width={14} height={14} className="pointer-events-none absolute right-2" />
    </span>
  )
}

export function DeadlineFields({ plan }: { plan: Plan }) {
  const d = deadlineText(plan)
  const left = leftText(plan)
  const late = plan.unit === 'hour' ? (d.hoursLeft ?? 0) < 0 : (d.daysLeft ?? 0) < 0

  if (plan.unit === 'hour') return <HoursField plan={plan} left={left} late={late} />

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DatePopover plan={plan} />
      <TimePopover plan={plan} />
      <p className={`text-[13px] font-semibold ${late ? 'text-blocked' : 'text-ink'}`} aria-live="polite">
        {left}
      </p>
    </div>
  )
}

/* ───────── 시간 단위: 몇 시간 안에 ───────── */

function HoursField({ plan, left, late }: { plan: Plan; left: string; late: boolean }) {
  // 처음 시간 단위로 바꿨을 때: 지금 남은 시간(없으면 48)을 넣어 둠
  const d = deadlineText(plan)
  const initial = plan.hours ?? Math.max(1, Math.min(MAX_HOURS, d.hoursLeft && d.hoursLeft > 0 ? d.hoursLeft : 48))
  const [draft, setDraft] = useState(String(initial))
  const commit = (raw: string) => {
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 1) return setDraft(String(plan.hours ?? initial))
    const next = deadlineInHours(n)
    setDraft(String(next.hours))
    updatePlan(next)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="inline-flex h-[41px] items-center gap-2 rounded-xl border-[1.5px] border-line bg-surface py-2.5 pr-3 pl-3 focus-within:border-ink">
        <img src={iconClock} alt="" width={16} height={16} />
        <span className="sr-only">마감까지 남은 시간 (시간)</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_HOURS}
          step={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit(e.currentTarget.value))}
          className="w-14 bg-transparent text-right font-mono text-sm font-medium text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span className="text-sm font-medium text-muted">시간</span>
      </label>
      <p className={`text-[13px] font-semibold ${late ? 'text-blocked' : 'text-ink'}`} aria-live="polite">
        {left}
      </p>
      <p className="w-full text-xs text-muted">
        마감 {d.short} · 지금부터 넣은 시간만큼 뒤가 마감이에요 (최대 {MAX_HOURS}시간)
      </p>
    </div>
  )
}

/* ───────── 일 단위: 시간 칸 (시 · 분) ───────── */

function TimePopover({ plan }: { plan: Plan }) {
  const [hh = '18', mm = '00'] = plan.time.split(':')
  // 마감 날짜가 오늘이면 지금보다 이른 시각은 못 골라요
  const min = minTimeOn(new Date(`${plan.date}T00:00:00`), earliestDeadline())
  const opts = timeOptions(hh, mm, min)
  const pick = (h: string, m: string) => {
    const [h2, m2] = clampTime(h, m, min)
    updatePlan({ time: `${h2}:${m2}` })
  }
  return (
    <Popover.Root>
      <Popover.Trigger className={`${FIELD} bg-fill-2 hover:bg-fill-3 data-[state=open]:outline-[1.5px] data-[state=open]:outline-ink`} aria-label={`마감 시각 ${plan.time}, 바꾸기`}>
        <img src={iconClock} alt="" width={16} height={16} />
        <span className="font-mono">{plan.time}</span>
        <img src={iconChevronDown} alt="" width={14} height={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={8} className="z-50 flex items-center gap-2 rounded-[20px] border border-line bg-surface p-3 shadow-[0_2px_6px_rgba(28,26,23,0.06),0_16px_40px_rgba(28,26,23,0.14)] outline-none">
          <span className="pr-1 text-[13px] font-medium text-muted">마감 시간</span>
          <ChipSelect label="시" value={hh} options={opts.hours} onChange={(h) => pick(h, mm)} />
          <span aria-hidden className="text-[13px] font-semibold text-muted">
            :
          </span>
          <ChipSelect label="분" value={mm} options={opts.minutes} onChange={(m) => pick(hh, m)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/* ───────── 일 단위: 날짜 칸 (달력 팝업) ───────── */

function DatePopover({ plan }: { plan: Plan }) {
  const [open, setOpen] = useState(false)
  const d = deadlineText(plan)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={`${FIELD} border-[1.5px] bg-surface ${open ? 'border-ink' : 'border-line hover:border-ink/40'}`}
        aria-label={`마감 날짜 ${d.long}, 달력 열기`}
      >
        <img src={iconCalendar} alt="" width={16} height={16} />
        {d.long}
        <img src={open ? iconChevronUp : iconChevronDown} alt="" width={14} height={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label="마감 날짜 고르기"
          className="z-50 outline-none"
          // 열리면 고른 날짜에 포커스 (방향키로 바로 움직일 수 있게)
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-day][tabindex="0"]')?.focus())
          }}
        >
          {open && <Calendar plan={plan} onDone={() => setOpen(false)} />}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Calendar({ plan, onDone }: { plan: Plan; onDone: () => void }) {
  const today = useMemo(startOfToday, [])
  // 고를 수 있는 가장 이른 마감 = 지금 이후 10분 단위. 그보다 이른 날짜 · 시각은 막아요
  const earliest = useMemo(() => earliestDeadline(), [])
  const firstDay = dayStart(earliest)
  const [picked, setPicked] = useState(() => {
    const d = parseDate(plan.date)
    return d < firstDay ? firstDay : d
  })
  const [view, setView] = useState(() => ({ y: picked.getFullYear(), m: picked.getMonth() }))
  const [hh0 = '18', mm0 = '00'] = plan.time.split(':')
  const [init] = useState(() => clampTime(hh0, mm0, minTimeOn(picked, earliest)))
  const [hh, setHh] = useState(init[0])
  const [mm, setMm] = useState(init[1])
  const min = minTimeOn(picked, earliest)
  const opts = timeOptions(hh, mm, min)
  const setTime = (h: string, m: string, on = picked) => {
    const [h2, m2] = clampTime(h, m, minTimeOn(on, earliest))
    setHh(h2)
    setMm(m2)
  }
  const gridRef = useRef<HTMLDivElement>(null)
  const days = monthGrid(view.y, view.m)
  const daysFromToday = Math.round((picked.getTime() - today.getTime()) / 86_400_000)

  const years = Array.from({ length: 4 }, (_, i) => firstDay.getFullYear() + i)

  const moveMonth = (delta: number) => setView((v) => ({ y: v.m + delta < 0 ? v.y - 1 : v.m + delta > 11 ? v.y + 1 : v.y, m: (v.m + delta + 12) % 12 }))

  /** 날짜로 포커스 옮기기 (다른 달이면 그 달로 넘김) */
  const focusDay = (target: Date) => {
    const date = target < firstDay ? firstDay : target
    setPicked(date)
    setTime(hh, mm, date)
    setView({ y: date.getFullYear(), m: date.getMonth() })
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toISODate(date)}"]`)?.focus())
  }

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, date: Date) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (step !== undefined) {
      e.preventDefault()
      focusDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + step))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      apply(date)
    }
  }

  const apply = (date = picked) => {
    const [h, m] = clampTime(hh, mm, minTimeOn(date, earliest))
    updatePlan({ date: toISODate(date), time: `${h}:${m}` })
    onDone()
  }

  const selectedLabel = `${picked.getMonth() + 1}월 ${picked.getDate()}일 (${WEEK[picked.getDay()]})`

  return (
    <div
      className="flex w-[312px] flex-col overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_2px_6px_rgba(28,26,23,0.06),0_16px_40px_rgba(28,26,23,0.14)]"
    >
      {/* 머리: ‹  2026년 ⌄  12월 ⌄  › */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달" className="flex size-8 items-center justify-center rounded-2xl bg-canvas hover:bg-fill-3">
          <img src={prevMonth} alt="" width={16} height={16} />
        </button>
        <div className="flex items-start gap-2">
          <ChipSelect label="연도" value={String(view.y)} options={years.map((y) => ({ value: String(y), label: `${y}년` }))} onChange={(y) => setView((v) => ({ ...v, y: Number(y) }))} />
          <ChipSelect label="월" value={String(view.m)} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: `${i + 1}월` }))} onChange={(m) => setView((v) => ({ ...v, m: Number(m) }))} />
        </div>
        <button type="button" onClick={() => moveMonth(1)} aria-label="다음 달" className="flex size-8 items-center justify-center rounded-2xl bg-canvas hover:bg-fill-3">
          <img src={nextMonth} alt="" width={16} height={16} />
        </button>
      </div>

      {/* 요일 + 날짜 */}
      <div ref={gridRef} role="grid" aria-label={`${view.y}년 ${view.m + 1}월`} className="flex flex-col px-4 pb-3">
        <div role="row" className="flex pt-2 pb-1">
          {WEEK.map((w, i) => (
            <span key={w} role="columnheader" aria-label={`${w}요일`} className={`flex h-6 w-10 items-center justify-center text-xs font-medium ${i === 0 ? 'text-[#d2604f]' : 'text-muted'}`}>
              {w}
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          {Array.from({ length: days.length / 7 }, (_, w) => (
            <div key={w} role="row" className="flex">
              {days.slice(w * 7, w * 7 + 7).map((date) => {
                const outside = date.getMonth() !== view.m
                const on = sameDay(date, picked)
                const red = date.getDay() === 0 || isHoliday(date)
                const past = date < firstDay
                return (
                  <span key={date.toISOString()} role="gridcell" aria-selected={on} className="flex size-10 items-center justify-center">
                    <button
                      type="button"
                      data-day={toISODate(date)}
                      tabIndex={on ? 0 : -1}
                      disabled={past}
                      onClick={() => focusDay(date)}
                      onDoubleClick={() => apply(date)}
                      onKeyDown={(e) => onKey(e, date)}
                      aria-label={`${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEK[date.getDay()]}요일${isHoliday(date) ? ', 공휴일' : ''}${sameDay(date, today) ? ', 오늘' : ''}`}
                      className={`relative flex size-9 items-center justify-center rounded-[18px] text-[13px] tracking-[-0.025em] disabled:cursor-not-allowed ${
                        on
                          ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(153,140,128,0.55),rgba(153,140,128,0)_62%),linear-gradient(#2b2724,#2b2724)] font-bold text-white'
                          : `font-medium hover:bg-fill-2 ${outside || past ? 'text-[#c9c3bc]' : red ? 'text-[#d2604f]' : 'text-ink'} ${sameDay(date, today) ? 'ring-1 ring-line ring-inset' : ''}`
                      }`}
                    >
                      {date.getDate()}
                      {isHoliday(date) && !on && <img src={holidayDot} alt="" width={4} height={4} className="absolute top-7 left-4" />}
                    </button>
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div aria-hidden className="h-px w-full bg-line" />

      {/* 고른 날짜 · 공휴일 범례 */}
      <div className="flex items-center justify-between px-5 pt-3 pb-1">
        <p className="flex items-center gap-2" aria-live="polite">
          <img src={selectedDot} alt="" width={6} height={6} />
          <span className="text-[13px] font-semibold text-ink">{selectedLabel}</span>
          <span className="text-xs text-muted">· {daysFromToday > 0 ? `오늘부터 ${daysFromToday}일` : daysFromToday === 0 ? '오늘' : `${-daysFromToday}일 전`}</span>
        </p>
        <p className="flex items-center gap-1 text-[11px] text-muted">
          <img src={legendHoliday} alt="" width={4} height={4} />
          공휴일
        </p>
      </div>

      {/* 마감 시간 */}
      <div className="flex items-center justify-between pt-2 pr-4 pb-3 pl-5">
        <span className="text-[13px] font-medium text-muted">마감 시간</span>
        <div className="flex items-center gap-2">
          <ChipSelect label="마감 시" value={hh} options={opts.hours} onChange={(h) => setTime(h, mm)} />
          <span aria-hidden className="text-[13px] font-semibold text-muted">
            :
          </span>
          <ChipSelect label="마감 분" value={mm} options={opts.minutes} onChange={(m) => setTime(hh, m)} />
        </div>
      </div>

      <div aria-hidden className="h-px w-full bg-line" />

      {/* 오늘 · 취소 · 적용 */}
      <div className="flex items-center justify-between py-3 pr-4 pl-5">
        <button type="button" onClick={() => focusDay(firstDay)} className="flex items-center gap-1.5 rounded-lg text-[13px] font-medium text-muted hover:text-ink">
          <img src={iconToday} alt="" width={16} height={16} />
          오늘
        </button>
        <div className="flex items-start gap-2">
          <button type="button" onClick={onDone} className="flex h-9 items-center justify-center rounded-[18px] border border-[#e3ded8] bg-surface px-4 text-[13px] font-semibold text-ink hover:bg-fill">
            취소
          </button>
          <button type="button" onClick={() => apply()} className="flex h-9 items-center justify-center rounded-[18px] bg-primary px-4 text-[13px] font-semibold text-on-primary hover:brightness-125">
            적용
          </button>
        </div>
      </div>

      <p className="flex items-center justify-center gap-1.5 bg-[#faf9f7] pt-2 pb-3 text-[11px] text-muted">
        <img src={iconKeyboard} alt="" width={14} height={14} />
        방향키로 날짜 이동 · Enter로 선택
      </p>
    </div>
  )
}
