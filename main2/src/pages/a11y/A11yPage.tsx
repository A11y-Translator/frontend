// 도구 › 웹 접근성 검사 — Figma 최종 · 수정 "project /overlay · 패널 목록 상태 / 이슈 상세".
// Oreum 은 "스페이스 하나 = 프로젝트 하나"라, 이 화면은 지금 프로젝트의 검사 결과 하나만 보여 줘요.
//
// 흐름
//  1) 검사 주소가 없으면: 주소 넣는 칸 (Figma 에 없는 첫 화면 — 시작하기 화면 톤으로)
//  2) "검사 시작": 검사 앱(main1)의 /embed/inspect 를 끼워 실제 검사 (개발 서버의 headless 크롬 + axe-core)
//     → 끝나면 main1 이 프로젝트 id 를 알려 줌(postMessage) → 저장하고 그 프로젝트의 검사 결과 화면
//  3) 다음부터는 바로 검사 결과 화면. 결과 화면의 "주소 바꾸기"를 누르면 1) 로 (재검사는 결과 화면의 버튼)
//
//  - 검사 결과 화면은 main1(C:\A11\src)의 화면을 본문에 꽉 차게 끼워 넣은 것이고, main1 은 끼워졌을 때
//    자기 사이드바 · 진행도(3D 산) · 프로젝트 목록을 숨기고 색을 Figma 값으로 바꿔요 (src/web/layout/embed.ts · embedded.css)
//  - 검사 주소 · 연결된 main1 프로젝트 id 는 지금은 이 브라우저에 저장 (서버가 붙으면 프로젝트 정보에 저장)
//  - main1 주소는 .env 의 VITE_A11Y_URL 로 바꿀 수 있어요 (기본: http://localhost:5173 = main1 의 npm run dev).
import { useEffect, useId, useState, type FormEvent } from 'react'
import { readJSON, writeJSON } from '@/api/storage'
import { PROJECT } from '@/data/mock'
import { GlassPanel, PrimaryButton } from '@/ui'

const A11Y_URL = (import.meta.env.VITE_A11Y_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:5173'
const A11Y_ORIGIN = new URL(A11Y_URL).origin

/** 이 프로젝트의 검사 설정 (브라우저 저장) */
interface A11ySetting {
  url: string
  /** main1 에서 만든(연결된) 프로젝트 id — 검사를 한 번 끝내면 생겨요 */
  projectId?: string
}
const KEY = 'oreum:a11y:v1'
const load = (): A11ySetting | null => {
  const v = readJSON(KEY) as Partial<A11ySetting> | null
  return v && typeof v.url === 'string' ? { url: v.url, projectId: typeof v.projectId === 'string' ? v.projectId : undefined } : null
}

const home = () => `${window.location.origin}/board`
const q = (v: string) => encodeURIComponent(v)
/** 검사 결과 화면 */
const resultUrl = (projectId: string) => `${A11Y_URL}/projects/${q(projectId)}/inspection?project=${q(projectId)}&home=${q(home())}`
/** 실제 검사 → 끝나면 결과 화면으로 */
const scanUrl = (s: A11ySetting) =>
  `${A11Y_URL}/embed/inspect?url=${q(s.url)}&name=${q(PROJECT.name)}${s.projectId ? `&project=${q(s.projectId)}` : ''}&home=${q(home())}`

/** 'example.com' 처럼 넣어도 https:// 를 붙여서 확인 (내 컴퓨터 주소 localhost · 127.0.0.1 은 http://) */
function checkUrl(raw: string): { ok: true; url: string } | { ok: false; message: string } {
  const v = raw.trim()
  if (!v) return { ok: false, message: '검사할 주소를 넣어 주세요.' }
  try {
    const scheme = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(v) ? 'http' : 'https'
    const u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(v) ? v : `${scheme}://${v}`)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, message: 'http 또는 https 로 시작하는 주소만 검사할 수 있어요.' }
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return { ok: false, message: '주소를 다시 확인해 주세요. 예: https://example.com' }
    return { ok: true, url: u.href }
  } catch {
    return { ok: false, message: '주소 형식이 올바르지 않아요. 예: https://example.com' }
  }
}

type Status = 'checking' | 'online' | 'offline'
type View = { kind: 'setup'; error?: string } | { kind: 'scan' } | { kind: 'result' }

export function A11yPage() {
  const [status, setStatus] = useState<Status>('checking')
  const [attempt, setAttempt] = useState(0)
  const [setting, setSetting] = useState<A11ySetting | null>(load)
  const [view, setView] = useState<View>(() => (setting?.projectId ? { kind: 'result' } : { kind: 'setup' }))

  const save = (next: A11ySetting) => {
    setSetting(next)
    writeJSON(KEY, next)
  }

  // 검사 앱(main1)이 켜져 있는지 확인 — 꺼져 있으면 빈 화면 대신 안내를 보여 줘요
  useEffect(() => {
    let alive = true
    setStatus('checking')
    fetch(A11Y_URL, { mode: 'no-cors', cache: 'no-store' })
      .then(() => alive && setStatus('online'))
      .catch(() => alive && setStatus('offline'))
    return () => {
      alive = false
    }
  }, [attempt])

  // main1 이 보내는 소식: 검사 끝(프로젝트 id) · 실패 · "주소 바꾸기"
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== A11Y_ORIGIN || typeof e.data !== 'object' || !e.data) return
      const data = e.data as { type?: string; projectId?: string; url?: string; message?: string }
      if (data.type === 'oreum:a11y-project' && data.projectId) {
        const next = { url: data.url ?? setting?.url ?? '', projectId: data.projectId }
        setSetting(next)
        writeJSON(KEY, next)
        setView({ kind: 'result' })
      } else if (data.type === 'oreum:a11y-error') {
        setView({ kind: 'setup', error: data.message ?? '검사하지 못했어요.' })
      } else if (data.type === 'oreum:a11y-change-url') {
        setView({ kind: 'setup' })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [setting?.url])

  if (status === 'checking') {
    return (
      <p role="status" className="m-auto p-6 text-sm text-muted">
        접근성 검사 화면을 불러오는 중…
      </p>
    )
  }
  if (status === 'offline') return <Offline onRetry={() => setAttempt((n) => n + 1)} />

  if (view.kind === 'setup') {
    return (
      <UrlSetup
        initial={setting?.url ?? ''}
        error={view.error}
        onCancel={setting?.projectId ? () => setView({ kind: 'result' }) : undefined}
        onSubmit={(url) => {
          // 주소가 바뀌어도 같은 프로젝트로 이어서 검사 (버전이 하나 올라가요)
          save({ url, projectId: setting?.projectId })
          setView({ kind: 'scan' })
        }}
      />
    )
  }

  const src = view.kind === 'scan' || !setting?.projectId ? scanUrl(setting ?? { url: '' }) : resultUrl(setting.projectId)
  return (
    <div className="flex h-full min-h-[560px] w-full flex-col bg-canvas">
      {/* key: 검사가 끝나 프로젝트 id 가 생기면 결과 화면 주소로 새로 불러와요 */}
      <iframe key={view.kind === 'scan' ? 'scan' : setting?.projectId} src={src} title="웹 접근성 검사 결과" className="min-h-0 w-full flex-1 border-0 bg-canvas" />
    </div>
  )
}

/* ───────── 검사 주소 넣기 (첫 화면 · 주소 바꾸기) ───────── */

function UrlSetup({ initial, error, onSubmit, onCancel }: { initial: string; error?: string; onSubmit: (url: string) => void; onCancel?: () => void }) {
  const [value, setValue] = useState(initial)
  const [message, setMessage] = useState(error ?? '')
  const id = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const checked = checkUrl(value)
    if (!checked.ok) return setMessage(checked.message)
    setMessage('')
    onSubmit(checked.url)
  }

  return (
    <div className="flex min-h-full w-full items-center justify-center px-(--gutter) py-10">
      <GlassPanel className="flex w-full max-w-[560px] flex-col gap-5 p-[clamp(22px,3vw,36px)]">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[clamp(20px,1rem+0.8vw,24px)] leading-[1.35] font-bold tracking-[-0.025em] text-ink">웹 접근성 검사</h1>
          <p className="text-sm leading-relaxed text-muted">
            {PROJECT.name} 화면의 주소를 넣으면 브라우저로 열어서 접근성 문제(WCAG 2.2 AA)를 찾아 줘요.
          </p>
        </div>

        <form noValidate onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor={id} className="text-[13px] font-semibold text-ink">
            검사할 주소
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={id}
              type="url"
              inputMode="url"
              autoComplete="url"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="https://"
              aria-invalid={message ? true : undefined}
              aria-describedby={`${id}-help${message ? ` ${id}-error` : ''}`}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- 이 화면에서 할 일은 주소 넣기 하나뿐이에요
              autoFocus
              className={`min-w-0 flex-1 rounded-xl border-[1.5px] bg-surface px-3.5 py-[11px] text-sm text-ink outline-none placeholder:text-muted focus-visible:border-ink ${
                message ? 'border-blocked' : 'border-line'
              }`}
            />
            <PrimaryButton type="submit">{initial ? '다시 검사' : '검사 시작'}</PrimaryButton>
          </div>
          {message && (
            <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-blocked">
              {message}
            </p>
          )}
          <ul id={`${id}-help`} className="m-0 mt-1 flex list-disc flex-col gap-1 pl-4 text-xs leading-relaxed text-muted">
            <li>배포한 주소(https://…)나, 이 컴퓨터에서 켠 개발 서버 주소(http://localhost:…)를 넣을 수 있어요.</li>
            <li>로그인해야 보이는 화면은 로그인 화면만 검사돼요.</li>
            <li>검사는 보통 10~30초 걸리고, 끝나면 결과 화면에서 &lsquo;재검사&rsquo;로 다시 확인할 수 있어요.</li>
          </ul>
        </form>

        {onCancel && (
          <button type="button" onClick={onCancel} className="self-start rounded text-[13px] font-medium text-muted hover:text-ink">
            ‹ 검사 결과로 돌아가기
          </button>
        )}
      </GlassPanel>
    </div>
  )
}

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="m-auto flex max-w-[440px] flex-col items-center gap-3 p-6 text-center">
      <h1 className="text-base font-bold text-ink">접근성 검사 앱이 꺼져 있어요</h1>
      <p className="text-sm leading-relaxed text-muted">
        검사는 전에 만든 A11y Translator 앱이 해요.
        <br />
        <code className="font-mono text-ink">C:\A11</code> 폴더에서 <code className="font-mono text-ink">npm run dev</code> 를 켠 뒤 다시 시도해 주세요.
      </p>
      <p className="font-mono text-xs text-muted">{A11Y_URL}</p>
      <button type="button" onClick={onRetry} className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:brightness-125">
        다시 불러오기
      </button>
    </div>
  )
}
