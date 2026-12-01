// 검사 결과 › 페이지 고르기 · 페이지별 버전 고르기 (+ 목록 옆 작은 × 로 삭제)
// 겉모양은 예전 그대로예요 — 페이지: 툴바의 흰 칸("페이지 1 / 3") · 버전: 아래쪽 작은 "검사 버전".
// 눌렀을 때 열리는 목록만 새로 만들었어요 (기본 <select> 목록에는 × 를 넣을 수 없어서).
// - 페이지 × = 이 페이지를 프로젝트에서 빼기 (모든 버전에서 지우고 다음 재검사부터 안 함)
// - 버전: 지금 페이지가 들어 있는 검사만 모아 "이 페이지의 버전 1, 2, 3…" · × = 그 버전에서 이 페이지 결과 지우기
// 목록 한 줄 = [고르기 버튼][× 버튼] 두 버튼이라 키보드(Tab) · 스크린리더로도 따로 누를 수 있어요.
import { useState, type ReactNode } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { formatScannedAt } from '@/web/common/issueHelpers'

export interface ScreenItem {
  page: string
  /** 이 페이지의 남은 문제 수 */
  open: number
  /** false = × 를 숨겨요 (첫 주소 페이지는 '주소 바꾸기'로만 바꿔요) */
  removable: boolean
}

export interface ScreenVersion {
  /** 프로젝트 전체 검사 번호 (주소의 ?v=) */
  version: number
  /** 이 페이지 기준 버전 번호 (1부터) */
  no: number
  scannedAt: string
  /** 그 버전에서 이 페이지의 문제 수 */
  issues: number
}

const Caret = () => (
  <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className="inspection-picker__caret">
    <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

function Menu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover.Portal>
      <Popover.Content align="start" sideOffset={6} collisionPadding={12} aria-label={label} className="inspection-picker__menu">
        <ul>{children}</ul>
      </Popover.Content>
    </Popover.Portal>
  )
}

function Row({
  current,
  onSelect,
  onRemove,
  removeLabel,
  children,
}: {
  current: boolean
  onSelect: () => void
  onRemove?: () => void
  removeLabel: string
  children: ReactNode
}) {
  return (
    <li className="inspection-picker__row">
      <button type="button" aria-current={current || undefined} onClick={onSelect} className="inspection-picker__select">
        {children}
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={removeLabel} title={removeLabel} className="inspection-picker__remove">
          <span aria-hidden>×</span>
        </button>
      )}
    </li>
  )
}

/** 툴바의 흰 칸 — 예전 "검사 페이지" 선택 칸과 같은 모양 */
export function ScreenPicker({
  icon,
  screens,
  page,
  onSelect,
  onRemove,
}: {
  icon: ReactNode
  screens: ScreenItem[]
  page: string
  onSelect: (page: string) => void
  /** 없으면 × 를 안 보여 줘요 (데모 데이터) */
  onRemove?: (page: string) => void
}) {
  const [open, setOpen] = useState(false)
  const index = screens.findIndex((s) => s.page === page)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className="inspection-page-select">
        {icon}
        <Popover.Trigger asChild>
          <button type="button" className="inspection-picker__trigger">
            <span className="sr-only">검사 페이지: </span>
            <span className="inspection-picker__value">{page}</span>
            <Caret />
          </button>
        </Popover.Trigger>
        <span>
          페이지 {index + 1} / {screens.length}
        </span>
      </div>
      <Menu label="검사 페이지">
        {screens.map((s) => (
          <Row
            key={s.page}
            current={s.page === page}
            onSelect={() => {
              onSelect(s.page)
              setOpen(false)
            }}
            onRemove={onRemove && s.removable ? () => onRemove(s.page) : undefined}
            removeLabel={`${s.page} 페이지 삭제`}
          >
            <span className="inspection-picker__value">{s.page}</span>
          </Row>
        ))}
      </Menu>
    </Popover.Root>
  )
}

/** 아래쪽 작은 "검사 버전" — 예전 버전 선택 칸 자리 · 지금 페이지의 버전만 */
export function VersionPicker({
  versions,
  current,
  onSelect,
  onRemove,
}: {
  /** 이 페이지의 버전들 (오래된 것 → 최신) */
  versions: ScreenVersion[]
  current: number | undefined
  onSelect: (version: number) => void
  onRemove?: (version: number) => void
}) {
  const [open, setOpen] = useState(false)
  const now = versions.find((v) => v.version === current) ?? versions[versions.length - 1]
  if (!now) return null
  // 하나뿐인 버전은 지우면 페이지가 비어서 × 를 숨겨요 (페이지를 빼려면 페이지 목록의 ×)
  const canRemove = !!onRemove && versions.length > 1
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <span className="inspection-version-select">
        검사 버전{' '}
        <Popover.Trigger asChild>
          <button type="button" className="inspection-picker__trigger">
            <span className="sr-only">이 페이지의 검사 버전: </span>
            버전 {now.no}
            <Caret />
          </button>
        </Popover.Trigger>
      </span>
      <Menu label="이 페이지의 검사 버전">
        {[...versions].reverse().map((v) => (
          <Row
            key={v.version}
            current={v.version === now.version}
            onSelect={() => {
              onSelect(v.version)
              setOpen(false)
            }}
            onRemove={canRemove ? () => onRemove!(v.version) : undefined}
            removeLabel={`버전 ${v.no} 삭제`}
          >
            <span className="inspection-picker__value">버전 {v.no}</span>
            <span className="inspection-picker__meta">{formatScannedAt(v.scannedAt)}</span>
          </Row>
        ))}
      </Menu>
    </Popover.Root>
  )
}
