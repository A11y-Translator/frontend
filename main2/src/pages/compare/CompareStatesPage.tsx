// Figma 최종 · "12-2 상태 · 실패 / 비어 있음 / 불러오는 중 · warm" (1191:12623) — 도구 › 상태.
// 버전 비교 화면이 보여 줄 수 있는 세 가지 상태를 한 화면에 모아 봐요 (각 카드의 버튼은 실제로 동작해요).
//  - 개발 서버를 불러오지 못했을 때 → "다시 불러오기": 잠깐 불러오는 중으로 바뀌었다가 버전 비교 화면으로
//  - 코멘트가 없을 때 → "코멘트 남기기": 버전 비교 화면으로
//  - 불러오는 중
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Page } from '@/layout/Page'
import { EmptyState, ErrorState, LoadingState } from '@/pages/rooms/RoomStates'

export function CompareStatesPage() {
  const navigate = useNavigate()
  const [retrying, setRetrying] = useState(false)

  const retry = () => {
    setRetrying(true)
    setTimeout(() => navigate('/tools/compare'), 900)
  }

  return (
    <Page>
      <header className="flex flex-wrap items-center justify-between gap-3 pt-[clamp(0px,2vh,18px)]">
        <h1 className="text-[clamp(20px,1rem+0.8vw,24px)] leading-[1.35] font-bold tracking-[-0.025em] text-ink">버전 비교 · 상태별 화면</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/tools/compare?state=error" className="rounded-full border border-line px-3.5 py-2 text-[13px] font-semibold text-ink hover:bg-fill-2">
            실패 화면을 버전 비교에서 보기
          </Link>
          <Link to="/tools/compare" className="rounded-full bg-primary px-3.5 py-2 text-[13px] font-semibold text-on-primary hover:brightness-125">
            버전 비교 열기
          </Link>
        </div>
      </header>

      <ul className="m-0 mt-6 grid list-none grid-cols-1 gap-6 p-0 @3xl:grid-cols-3">
        <StateCard caption="개발 서버를 불러오지 못했을 때">{retrying ? <LoadingState bare /> : <ErrorState bare onRetry={retry} />}</StateCard>
        <StateCard caption="코멘트가 없을 때">
          <EmptyState bare onAction={() => navigate('/tools/compare')} />
        </StateCard>
        <StateCard caption="불러오는 중">
          <LoadingState bare />
        </StateCard>
      </ul>
    </Page>
  )
}

/** 캡션 + 흰 카드 (Figma: 둥근 28 · 높이 약 250) */
function StateCard({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-3">
      <h2 className="text-xs font-medium text-muted">{caption}</h2>
      <div className="flex h-[300px] items-center justify-center rounded-[28px] border border-line bg-surface shadow-[0_20px_22px_rgb(28_26_23/0.06)]">{children}</div>
    </li>
  )
}
