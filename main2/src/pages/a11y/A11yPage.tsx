// 도구 › 웹 접근성 검사 — Figma 최종 · 수정 "project /overlay · 패널 목록 상태 / 이슈 상세".
// Oreum 은 "스페이스 하나 = 프로젝트 하나"라, 이 화면은 지금 프로젝트의 검사 결과 하나만 보여 줘요.
//
// 흐름
//  1) 검사 주소가 없으면: 주소 넣는 칸 (Figma 에 없는 첫 화면 — 시작하기 화면 톤으로)
//  2) "검사 시작": 검사 앱(main1)의 /embed/inspect 를 끼워 실제 검사 (개발 서버의 headless 크롬 + axe-core)
//     → 끝나면 main1 이 프로젝트 id 를 알려 줌(postMessage) → 저장하고 그 프로젝트의 검사 결과 화면
//  3) 다음부터는 바로 검사 결과 화면. 결과 화면의 "주소 바꾸기"를 누르면 1) 로 (재검사는 결과 화면의 버튼)
//
//  - 검사 결과 화면은 main1(저장소 맨 위 src)의 화면을 본문에 꽉 차게 끼워 넣은 것이고, main1 은 끼워졌을 때
//    자기 사이드바 · 진행도(3D 산) · 프로젝트 목록을 숨기고 색을 Figma 값으로 바꿔요 (src/web/layout/embed.ts · embedded.css)
//  - 검사 주소 · 연결된 main1 프로젝트 id 는 지금은 이 브라우저에 저장 (서버가 붙으면 프로젝트 정보에 저장)
//  - main1 주소: 개발 중(npm run dev)에는 http://localhost:5173 (main1 의 npm run dev),
//    배포 버전에서는 오름과 같은 사이트의 /a11y-app/ — 오름을 빌드할 때 main1 화면도 같이 빌드해서 넣어요 (scripts/build-a11y.mjs).
//    검사는 오름 배포의 Vercel 서버 함수(api/scan.ts)가 해요. 다른 주소를 쓰려면 .env 의 VITE_A11Y_URL
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { currentSpace, readJSON, removeKey, spaceKey, writeJSON } from '@/api/storage'
import { PROJECT, WORKSPACES } from '@/data/mock'
import { useWorkspace } from '@/data/sessionStore'
import { lastPage, pageName } from '@/layout/lastPage'
import { useNavigate } from 'react-router-dom'
import { GlassPanel, PageHeader, PrimaryButton } from '@/ui'

const A11Y_URL =
  (import.meta.env.VITE_A11Y_URL as string | undefined)?.replace(/\/$/, '') ||
  (import.meta.env.DEV ? 'http://localhost:5173' : `${window.location.origin}/a11y-app`)
const A11Y_ORIGIN = new URL(A11Y_URL).origin
/**
 * 검사 앱이 이 컴퓨터의 개발 서버(npm run dev)인지 — 로그인 창 열기 · 로그인 상태 넘기기는 개발 서버에서만 돼요.
 * 배포된 오름(/a11y-app/)에서는 Vercel 서버 함수(api/scan.ts)가 공개된 주소만 검사해요.
 */
const LOCAL_A11Y = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(A11Y_ORIGIN)

/** 이 프로젝트의 검사 설정 (브라우저 저장) */
interface A11ySetting {
  url: string
  /** main1 에서 만든(연결된) 프로젝트 id — 검사를 한 번 끝내면 생겨요 */
  projectId?: string
  /** 같은 사이트의 다른 페이지도 찾아서 검사 (첫 페이지 링크에서 · 최대 MAX_PAGES 페이지) */
  discover?: boolean
  /** 직접 추가한 페이지 (전체 주소) */
  extra?: string[]
}
/** 스페이스(= 프로젝트)마다 따로 저장 — spaceKey(KEY) */
const KEY = 'oreum:a11y:v1'
/** 한 번에 검사하는 최대 페이지 수 (main1 의 MAX_PAGES 와 같음) */
const MAX_PAGES = 10
/**
 * [개발 서버에서만] /a11y?reset — 검사를 한 번도 안 한 처음 상태로.
 * Oreum 의 검사 설정을 지우고, 검사 앱(main1)의 검사 기록도 숨긴 창(?reset)으로 함께 지워요. 주소의 ?reset 은 바로 없애요.
 */
const RESET = import.meta.env.DEV && new URLSearchParams(window.location.search).has('reset')
if (RESET) {
  removeKey(spaceKey(KEY))
  window.history.replaceState(window.history.state, '', window.location.pathname)
}

const load = (): A11ySetting | null => {
  const v = readJSON(spaceKey(KEY)) as Partial<A11ySetting> | null
  if (!v || typeof v.url !== 'string') return null
  return {
    url: v.url,
    projectId: typeof v.projectId === 'string' ? v.projectId : undefined,
    discover: v.discover !== false,
    extra: Array.isArray(v.extra) ? v.extra.filter((x): x is string => typeof x === 'string') : [],
  }
}

/** 검사 앱에 만들 프로젝트 이름 — 기본 스페이스는 이 프로젝트 이름(캠퍼스 앱), 다른 스페이스는 그 스페이스 이름 */
function projectName() {
  const id = currentSpace()
  return id === WORKSPACES[0].id ? PROJECT.name : (WORKSPACES.find((w) => w.id === id)?.name ?? PROJECT.name)
}

/** "‹ 이전 화면" 버튼이 갈 곳 — 이 화면에 들어오기 바로 전 화면 (없으면 메인보드) · 글자는 짧은 화면 이름 */
const home = () => `${window.location.origin}${lastPage()}`
const homeLabel = () => pageName(lastPage())
const q = (v: string) => encodeURIComponent(v)
/** 검사 결과 화면 */
const resultUrl = (projectId: string) => `${A11Y_URL}/projects/${q(projectId)}/inspection?project=${q(projectId)}&home=${q(home())}&homeLabel=${q(homeLabel())}`
/** 실제 검사 → 끝나면 결과 화면으로 */
const scanUrl = (s: A11ySetting) => {
  const extra = (s.extra ?? []).slice(0, MAX_PAGES - 1)
  const discover = s.discover === false ? 0 : Math.max(0, MAX_PAGES - 1 - extra.length)
  return (
    `${A11Y_URL}/embed/inspect?url=${q(s.url)}&name=${q(projectName())}${s.projectId ? `&project=${q(s.projectId)}` : ''}` +
    `&discover=${discover}${extra.length ? `&extra=${q(extra.join('\n'))}` : ''}&home=${q(home())}&homeLabel=${q(homeLabel())}`
  )
}

/** "/pricing" 처럼 적은 페이지를 검사 주소 기준 전체 주소로 */
function resolvePages(raw: string, base: string): { ok: true; urls: string[] } | { ok: false; message: string } {
  const lines = raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (lines.length > MAX_PAGES - 1) return { ok: false, message: `페이지는 ${MAX_PAGES - 1}개까지 직접 추가할 수 있어요.` }
  const urls: string[] = []
  for (const line of lines) {
    try {
      const u = new URL(line, base)
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error()
      urls.push(u.href)
    } catch {
      return { ok: false, message: `"${line}" 은 페이지 주소로 쓸 수 없어요. 예: /pricing` }
    }
  }
  return { ok: true, urls: [...new Set(urls)] }
}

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

/** ?reset 때 검사 앱(main1) 기록 지우기를 끝냈는지 — 끝나기 전에 다른 화면에 갔다 오면 다시 시도해요 */
let main1Reset = false

export function A11yPage() {
  const [resetting, setResetting] = useState(RESET && !main1Reset)
  const space = useWorkspace().current
  return (
    <>
      {resetting && (
        <iframe
          src={`${A11Y_URL}/?reset`}
          title="검사 기록 지우기"
          hidden
          onLoad={() => {
            main1Reset = true
            setResetting(false)
          }}
        />
      )}
      {/* 스페이스를 바꾸면 그 스페이스(프로젝트)의 검사 설정 · 결과로 새로 그려요 */}
      <A11yPageInner key={space.id} />
    </>
  )
}

function A11yPageInner() {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate
  const [status, setStatus] = useState<Status>('checking')
  const [attempt, setAttempt] = useState(0)
  const [setting, setSetting] = useState<A11ySetting | null>(load)
  const [view, setView] = useState<View>(() => (setting?.projectId ? { kind: 'result' } : { kind: 'setup' }))

  const settingRef = useRef(setting)
  const save = (next: A11ySetting) => {
    settingRef.current = next
    setSetting(next)
    writeJSON(spaceKey(KEY), next)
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
      const data = e.data as { type?: string; projectId?: string; url?: string; message?: string; page?: string }
      if (data.type === 'oreum:a11y-page-removed' && data.page) {
        // 검사 결과에서 화면을 지웠으면 "페이지 직접 추가" 목록에서도 빼요 (다음에 주소를 바꿔 검사할 때 다시 들어가지 않게)
        const prev = settingRef.current
        if (prev?.extra?.length) save({ ...prev, extra: prev.extra.filter((u) => screenKey(u) !== data.page) })
      } else if (data.type === 'oreum:a11y-project' && data.projectId) {
        // 자동 찾기 · 직접 추가한 페이지 설정은 그대로 두고 주소 · 프로젝트 id 만 바꿔요 (안 그러면 다음 검사 때 직접 추가한 페이지가 사라져요)
        const prev = settingRef.current
        const next: A11ySetting = { ...prev, url: data.url ?? prev?.url ?? '', projectId: data.projectId }
        save(next)
        setView({ kind: 'result' })
      } else if (data.type === 'oreum:a11y-error') {
        setView({ kind: 'setup', error: data.message ?? '검사하지 못했어요.' })
      } else if (data.type === 'oreum:a11y-back') {
        // 검사 결과의 "‹ 이전 화면" — 새로고침 없이 바로 전 화면으로
        navigateRef.current(lastPage())
      } else if (data.type === 'oreum:a11y-change-url') {
        setView({ kind: 'setup' })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
    // save · settingRef 는 늘 최신 값을 써요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 결과 화면의 '재검사'도 지금 로그인 상태로 하도록, 이 화면에 올 때마다 한 번 넘겨 둬요
  useEffect(() => {
    if (status === 'online' && settingRef.current?.url) void shareOwnLogin(settingRef.current.url)
  }, [status])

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
        initial={setting}
        error={view.error}
        onCancel={setting?.projectId ? () => setView({ kind: 'result' }) : undefined}
        onSubmit={async (next) => {
          // Oreum 자기 화면이면 지금 로그인 상태를 검사 서버에 넘겨줘요 (로그인 창 없이 /board 등을 바로 검사)
          await shareOwnLogin(next.url)
          save(nextSetting(setting, next))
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

/**
 * 주소를 바꿔 다시 검사할 때 — 버전은 "프로젝트 화면 전체를 한 번 검사한 것"이 되게 해요.
 *  - 같은 사이트: 같은 프로젝트의 다음 버전. 첫 주소만 바꿨으면 예전 첫 주소도 "직접 추가"에 남겨서,
 *    버전 2 가 버전 1 과 다른 화면만 담기지 않게 해요 (빼고 싶으면 입력칸에서 지우면 돼요)
 *  - 다른 사이트: 버전끼리 비교할 수 없으니 새 프로젝트로 (버전 1 부터)
 */
/** 검사할 주소가 Oreum 자기 화면(같은 출처)인지 */
const isOwnSite = (url: string) => {
  try {
    return new URL(url).origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Oreum 자기 화면을 검사할 때: 지금 이 브라우저의 Oreum 로그인 · 데이터(localStorage 의 oreum:* 값)를
 * 검사 서버(이 컴퓨터의 main1 개발 서버)에 넘겨서, 검사용 크롬도 로그인된 채로 열게 해요.
 * 다른 사이트는 아무것도 보내지 않아요 (그때는 '로그인 창 열기'). 실패해도 검사는 그대로 진행해요.
 */
async function shareOwnLogin(url: string) {
  if (!LOCAL_A11Y || !isOwnSite(url)) return
  try {
    const localStorageItems: { name: string; value: string }[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i)
      if (name?.startsWith('oreum:')) localStorageItems.push({ name, value: localStorage.getItem(name) ?? '' })
    }
    await fetch(`${A11Y_URL}/__inspect/login/import?url=${q(url)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localStorage: localStorageItems }),
    })
  } catch {
    /* 검사 서버가 이전 버전이면 그냥 로그인 없이 검사돼요 */
  }
}

/** 전체 주소 → 검사 결과의 화면 키('/board') — main1 shared/api/live.ts 의 pathOf 와 같은 규칙 */
function screenKey(url: string) {
  try {
    const u = new URL(url)
    return (u.pathname.replace(/\/$/, '') || '/') + u.search
  } catch {
    return url
  }
}

function nextSetting(prev: A11ySetting | null, next: Omit<A11ySetting, 'projectId'>): A11ySetting {
  if (!prev?.projectId) return next
  const origin = (u: string) => new URL(u).origin
  if (origin(prev.url) !== origin(next.url)) return next
  const key = screenKey
  const extra = next.extra ?? []
  const keep = key(prev.url) !== key(next.url) && !extra.some((u) => key(u) === key(prev.url)) && extra.length < MAX_PAGES - 1
  return { ...next, extra: keep ? [...extra, prev.url] : extra, projectId: prev.projectId }
}

/* ───────── 검사 주소 넣기 (첫 화면 · 주소 바꾸기) ───────── */

const FIELD = 'min-w-0 rounded-xl border-[1.5px] bg-surface px-3.5 py-[11px] text-sm text-ink outline-none placeholder:text-muted focus-visible:border-ink'

function UrlSetup({
  initial,
  error,
  onSubmit,
  onCancel,
}: {
  initial: A11ySetting | null
  error?: string
  onSubmit: (next: Omit<A11ySetting, 'projectId'>) => void
  onCancel?: () => void
}) {
  const [value, setValue] = useState(initial?.url ?? '')
  const [discover, setDiscover] = useState(initial?.discover !== false)
  const [pages, setPages] = useState(() => (initial?.extra ?? []).map((u) => pathOf(u, initial?.url)).join('\n'))
  const [message, setMessage] = useState(error ?? '')
  const id = useId()
  const checked = checkUrl(value)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!checked.ok) return setMessage(checked.message)
    const extra = resolvePages(pages, checked.url)
    if (!extra.ok) return setMessage(extra.message)
    setMessage('')
    onSubmit({ url: checked.url, discover, extra: extra.urls })
  }

  return (
    // 다른 화면처럼 제목을 맨 위에 두고(가운데 정렬 X), 그 아래 입력 칸 — 열었을 때 한눈에 보이게
    <div className="flex min-h-full w-full flex-col gap-[clamp(14px,2.4vh,22px)] px-(--gutter) pt-(--page-top) pb-6">
      <PageHeader title="웹 접근성 검사" sub={`${projectName()} 화면의 주소를 넣으면 브라우저로 열어서 접근성 문제(WCAG 2.2 AA)를 찾아 줘요.`} />
      <GlassPanel className="flex w-full max-w-[760px] flex-col gap-[clamp(14px,2.2vh,20px)] p-[clamp(18px,2.4vw,28px)]">

        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          {/* 검사 주소 */}
          <div className="flex flex-col gap-2">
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
                className={`flex-1 ${FIELD} ${message ? 'border-blocked' : 'border-line'}`}
              />
              <PrimaryButton type="submit">{initial?.projectId ? '다시 검사' : '검사 시작'}</PrimaryButton>
            </div>
            {message && (
              <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-blocked">
                {message}
              </p>
            )}
            <p id={`${id}-help`} className="text-xs leading-relaxed text-muted">
              {LOCAL_A11Y
                ? '배포한 주소(https://…)나, 이 컴퓨터에서 켠 개발 서버 주소(http://localhost:…)를 넣을 수 있어요.'
                : '인터넷에 공개된 주소(https://…)를 넣어 주세요. 내 컴퓨터 주소(localhost)는 검사할 수 없어요.'}{' '}
              검사는 페이지 수에 따라 10초~2분쯤 걸려요.
            </p>
          </div>

          {/* 여러 페이지 */}
          <fieldset className="flex flex-col gap-2.5 rounded-2xl border border-line p-4">
            <legend className="px-1 text-[13px] font-semibold text-ink">검사할 페이지</legend>
            <label className="flex items-start gap-2.5 text-sm text-ink">
              <input type="checkbox" checked={discover} onChange={(e) => setDiscover(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[#5b6620]" />
              <span>
                같은 사이트의 다른 페이지도 찾아서 검사
                <span className="block text-xs text-muted">첫 페이지의 링크를 따라가 /main · /pricing 같은 페이지를 찾아요 (한 번에 최대 {MAX_PAGES}페이지)</span>
              </span>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-ink">
                페이지 직접 추가 <span className="font-normal text-muted">(선택 · 한 줄에 하나)</span>
              </span>
              <textarea
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                rows={2}
                placeholder={'/pricing\n/contact'}
                className={`resize-y font-mono text-[13px] ${FIELD} border-line`}
              />
              <span className="text-xs text-muted">링크가 없어 자동으로 못 찾는 페이지(메뉴 안쪽 · 버튼으로만 가는 곳)를 적어 주세요.</span>
            </label>
          </fieldset>
        </form>

        {/* 로그인해야 보이는 화면 — 로그인 창(크롬)을 이 컴퓨터에 띄워야 해서 개발 서버에서만 */}
        {LOCAL_A11Y && <LoginSection url={checked.ok ? checked.url : null} />}

        {onCancel && (
          <button type="button" onClick={onCancel} className="self-start rounded text-[13px] font-medium text-muted hover:text-ink">
            ‹ 검사 결과로 돌아가기
          </button>
        )}
      </GlassPanel>
    </div>
  )
}

/** 저장해 둔 전체 주소 → 입력칸에 보여 줄 "/pricing" (같은 사이트면 경로만) */
function pathOf(url: string, base?: string) {
  try {
    const u = new URL(url)
    return base && new URL(base).origin === u.origin ? `${u.pathname}${u.search}` : url
  } catch {
    return url
  }
}

/* ───────── 로그인해야 보이는 화면: 한 번 로그인해 두고 그 상태로 검사 ───────── */
// 검사 서버(main1 개발 서버 · dev/inspectProxy.ts)가 화면이 보이는 크롬 창을 띄우고, 사용자가 직접 로그인한 뒤 창을 닫으면
// 그 사이트의 로그인 상태(쿠키 등)를 이 컴퓨터에 저장해요. 이후 검사 · 재검사 · 페이지 자동 찾기는 로그인된 채로 해요.
// 비밀번호는 저장하지 않아요.

type LoginState = { kind: 'idle' } | { kind: 'saved'; at: string } | { kind: 'waiting' } | { kind: 'error'; message: string }

function LoginSection({ url }: { url: string | null }) {
  const [state, setState] = useState<LoginState>({ kind: 'idle' })
  const origin = url ? new URL(url).origin : null
  const api = (path: string) => `${A11Y_URL}/__inspect/login/${path}?url=${q(url ?? '')}`

  // 주소(사이트)가 바뀌면 그 사이트에 저장된 로그인이 있는지 확인
  useEffect(() => {
    if (!origin) return setState({ kind: 'idle' })
    let alive = true
    fetch(api('status'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { saved?: boolean; savedAt?: string; busy?: boolean }) => {
        if (!alive) return
        setState(d.busy ? { kind: 'waiting' } : d.saved && d.savedAt ? { kind: 'saved', at: d.savedAt } : { kind: 'idle' })
      })
      .catch(() => alive && setState({ kind: 'idle' }))
    return () => {
      alive = false
    }
    // origin 이 같으면 다시 확인하지 않아요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin])

  const start = async () => {
    setState({ kind: 'waiting' })
    try {
      const r = await fetch(api('start'), { method: 'POST' })
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; savedAt?: string; error?: string }
      if (!r.ok) throw new Error(d.error || '로그인 창을 열지 못했어요.')
      setState(d.ok && d.savedAt ? { kind: 'saved', at: d.savedAt } : { kind: 'error', message: '로그인 상태를 저장하지 못했어요. 다시 시도해 주세요.' })
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : '로그인 창을 열지 못했어요.' })
    }
  }

  const clear = async () => {
    await fetch(api('clear'), { method: 'POST' }).catch(() => undefined)
    setState({ kind: 'idle' })
  }

  const time = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

  // Oreum 자기 화면은 지금 로그인을 자동으로 넘겨줘서(shareOwnLogin) 로그인 창이 필요 없어요
  if (url && isOwnSite(url)) {
    return (
      <section aria-labelledby="a11y-login-title" className="flex flex-col gap-1.5 rounded-2xl bg-fill px-4 py-3.5">
        <h2 id="a11y-login-title" className="text-[13px] font-semibold text-ink">
          로그인해야 보이는 화면
        </h2>
        <p className="text-xs leading-relaxed text-muted">
          <span aria-hidden className="mr-1 text-[#5b6620]">
            ✓
          </span>
          Oreum 화면은 <b className="font-semibold text-ink">지금 로그인한 상태 그대로</b> 검사해요. 로그인 창을 열 필요가 없어요.
        </p>
      </section>
    )
  }

  return (
    <section aria-labelledby="a11y-login-title" className="flex flex-col gap-2.5 rounded-2xl bg-fill px-4 py-3.5">
      <h2 id="a11y-login-title" className="text-[13px] font-semibold text-ink">
        로그인해야 보이는 화면
      </h2>
      <p className="text-xs leading-relaxed text-muted">
        한 번 로그인해 두면 그 상태로 검사해요. 버튼을 누르면 Chrome 창이 열려요 — 평소처럼 로그인한 뒤 <b className="font-semibold text-ink">창을 닫아 주세요</b>. 비밀번호는 저장하지 않고,
        로그인 상태만 이 컴퓨터에 둬요. 테스트용 계정을 쓰는 걸 추천해요.
      </p>
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {state.kind === 'waiting' ? (
          <p role="status" className="text-[13px] font-medium text-ink">
            열린 Chrome 창에서 로그인한 뒤 창을 닫아 주세요…
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void start()}
              disabled={!url}
              className="rounded-full border border-line bg-surface px-3.5 py-2 text-[13px] font-semibold text-ink hover:bg-fill-2 disabled:opacity-40"
            >
              {state.kind === 'saved' ? '다시 로그인하기' : '로그인 창 열기'}
            </button>
            {state.kind === 'saved' && (
              <>
                <span className="text-[13px] text-ink">
                  <span aria-hidden className="mr-1 text-[#5b6620]">
                    ✓
                  </span>
                  {origin?.replace(/^https?:\/\//, '')} 로그인 저장됨 · {time(state.at)}
                </span>
                <button type="button" onClick={() => void clear()} className="rounded text-[13px] font-medium text-muted underline underline-offset-2 hover:text-ink">
                  지우기
                </button>
              </>
            )}
            {!url && <span className="text-xs text-muted">먼저 검사할 주소를 넣어 주세요.</span>}
          </>
        )}
      </div>
      {state.kind === 'error' && (
        <p role="alert" className="text-[13px] font-medium text-blocked">
          {state.message}
        </p>
      )}
    </section>
  )
}

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="m-auto flex max-w-[440px] flex-col items-center gap-3 p-6 text-center">
      <h1 className="text-base font-bold text-ink">{LOCAL_A11Y ? '접근성 검사 앱이 꺼져 있어요' : '접근성 검사 앱에 연결하지 못했어요'}</h1>
      <p className="text-sm leading-relaxed text-muted">
        검사는 전에 만든 A11y Translator 앱이 해요.
        <br />
        {LOCAL_A11Y ? (
          <>
            저장소 맨 위 폴더에서 <code className="font-mono text-ink">npm run dev</code> 를 켠 뒤 다시 시도해 주세요.
          </>
        ) : (
          '잠시 후 다시 시도해 주세요. 계속 안 되면 검사 앱 배포 주소(VITE_A11Y_URL)를 확인해 주세요.'
        )}
      </p>
      <p className="font-mono text-xs text-muted">{A11Y_URL}</p>
      <button type="button" onClick={onRetry} className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:brightness-125">
        다시 불러오기
      </button>
    </div>
  )
}
