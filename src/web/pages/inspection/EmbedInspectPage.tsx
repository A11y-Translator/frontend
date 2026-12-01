// [Oreum 안에서만] 프로젝트 검사 주소로 실제 검사하기 — /embed/inspect?url=…&name=…&project=…&discover=…&extra=…
// 로그인해야 보이는 사이트는 검사 서버가 사이트별로 저장해 둔 로그인 상태를 자동으로 써요 (dev/inspectProxy.ts)
// Oreum(main2)의 "웹 접근성 검사"에서 주소를 넣으면 이 화면이 끼워져서:
//  1) project 가 이 앱에 있으면 그 주소로 재검사(다음 버전), 없으면 이름 · 주소로 프로젝트를 새로 만들고 검사
//     (실제 검사 = 개발 서버의 headless 크롬 + axe-core · dev/inspectProxy.ts — 서버 모드면 백엔드)
//  2) 끝나면 Oreum 에 프로젝트 id 를 알려 주고(postMessage) 그 프로젝트의 검사 결과 화면으로 이동
//  3) 실패하면 이유를 보여 주고, Oreum 쪽 "주소 바꾸기"로 돌아갈 수 있게 알려 줌
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { actions, useAppState } from '@/shared/store'
import { normalizeUrl } from '@/shared/api/url'
import { MAX_PAGES, type InspectProgress } from '@/shared/api/types'
import { notifyOreum } from '@/web/layout/embed'

export default function EmbedInspectPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { projects } = useAppState()
  const [progress, setProgress] = useState<InspectProgress | null>(null)
  const [error, setError] = useState('')
  const started = useRef(false)

  const url = params.get('url') ?? ''
  const name = params.get('name')?.trim() || '새 프로젝트'
  const projectId = params.get('project') ?? ''
  // 여러 페이지 검사: discover = 첫 페이지 링크에서 자동으로 찾을 페이지 수 · extra = 직접 넣은 페이지(줄바꿈으로 구분)
  const discover = Math.max(0, Math.min(MAX_PAGES - 1, Number(params.get('discover')) || 0))
  const extraUrls = (params.get('extra') ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_PAGES - 1)

  useEffect(() => {
    if (started.current) return // 개발 모드에서 두 번 돌지 않게
    started.current = true
    const checked = normalizeUrl(url)
    if (!checked.ok) {
      setError(checked.message)
      notifyOreum({ type: 'oreum:a11y-error', message: checked.message })
      return
    }
    ;(async () => {
      try {
        const existing = projects.find((p) => p.id === projectId)
        let id = existing?.id
        const pages = { extraUrls, discover }
        if (existing) {
          await actions.reinspect(existing.id, setProgress, { url: checked.url, ...pages })
        } else {
          const created = await actions.createProjectAndInspect({ name, url: checked.url, ...pages }, setProgress)
          id = created.id
        }
        notifyOreum({ type: 'oreum:a11y-project', projectId: id, url: checked.url })
        navigate(`/projects/${encodeURIComponent(id!)}/inspection?project=${encodeURIComponent(id!)}`, { replace: true })
      } catch (e) {
        const message = e instanceof Error ? e.message : '검사하지 못했어요.'
        setError(message)
        notifyOreum({ type: 'oreum:a11y-error', message })
      }
    })()
    // 처음 한 번만 실행해요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex min-h-full items-center justify-center p-8 font-pretendard">
      <div className="flex w-full max-w-[460px] flex-col items-center gap-3 rounded-3xl bg-white px-8 py-10 text-center shadow-[0_20px_22px_rgba(28,26,23,0.08)]">
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-3">
            <h1 className="text-lg font-bold text-[#1c1a18]">검사하지 못했어요</h1>
            <p className="text-sm leading-relaxed text-[#5c6068]">{error}</p>
            <p className="font-mono text-xs break-all text-[#857e77]">{url}</p>
            <p className="text-[13px] text-[#5c6068]">위의 &lsquo;주소 바꾸기&rsquo;에서 주소를 확인하고 다시 검사해 주세요.</p>
          </div>
        ) : (
          <div role="status" className="flex flex-col items-center gap-3">
            <span aria-hidden className="size-8 animate-spin rounded-full border-[3px] border-[#e9e5e0] border-t-[#5b6620] motion-reduce:animate-none" />
            <h1 className="text-lg font-bold text-[#1c1a18]">{name} 검사 중이에요</h1>
            <p className="font-mono text-xs break-all text-[#857e77]">{url}</p>
            <p className="text-sm text-[#5c6068]">
              {progress && progress.total > 1
                ? `페이지 ${progress.done} / ${progress.total} 검사했어요 · ${progress.page}`
                : '브라우저로 페이지를 열어 WCAG 2.2 AA 기준으로 확인하고 있어요. 보통 10~30초 걸려요.'}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
