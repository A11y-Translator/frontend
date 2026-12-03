// 접힌 사이드바의 이름표 — 아이콘에 마우스를 올리거나 키보드(Tab)로 가면 오른쪽에 이름이 떠요.
// 사이드바는 가로로 넘치는 걸 잘라서(overflow) 안에 그리면 안 보여요 → body 에 붙여 화면 좌표로 띄워요.
// 화면낭독기는 링크 안의 sr-only 이름을 읽으니, 이름표는 눈으로 보는 용도라 aria-hidden.
import { useCallback, useEffect, useState, type FocusEvent, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'

interface Tip {
  label: string
  top: number
  left: number
}

export function useNavTip(enabled: boolean) {
  const [tip, setTip] = useState<Tip | null>(null)
  const hide = useCallback(() => setTip(null), [])

  // 접기/펼치기 · 스크롤 · Esc 면 지워요
  useEffect(() => {
    if (!enabled) setTip(null)
  }, [enabled])
  useEffect(() => {
    if (!tip) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTip(null)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
    }
  }, [tip, hide])

  const show = (el: Element, label: string) => {
    const r = el.getBoundingClientRect()
    setTip({ label, top: r.top + r.height / 2, left: r.right + 10 })
  }

  /** 이름표를 붙일 칸(li 등)에 펼쳐 넣는 props */
  const tipProps = (label: string) =>
    enabled
      ? {
          onPointerEnter: (e: PointerEvent<HTMLElement>) => show(e.currentTarget, label),
          onPointerLeave: hide,
          // 마우스 클릭으로 생긴 초점에는 안 띄우고, 키보드 초점에만
          onFocus: (e: FocusEvent<HTMLElement>) => {
            if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) show(e.currentTarget, label)
          },
          onBlur: hide,
        }
      : {}

  const node =
    tip &&
    createPortal(
      <div
        aria-hidden
        className="pointer-events-none fixed z-[80] -translate-y-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-surface shadow-[0_6px_18px_rgb(28_26_23/0.22)]"
        style={{ top: tip.top, left: tip.left }}
      >
        {tip.label}
      </div>,
      document.body,
    )

  return { tipProps, tip: node }
}
