/// <reference lib="dom" />
// ↑ page.evaluate 안의 코드는 브라우저에서 돌아서 window·document 타입이 필요해요
// 실제 URL 접근성 검사 — 개발 서버(dev/inspectProxy.ts)와 배포 서버(main2/api/scan.ts · api/scan.ts)가 같이 써요.
// 오름 폴더(main2) 안에 두는 이유: Vercel 오름 프로젝트(Root Directory = main2)는 main2 에만 패키지를 설치해서,
// 밖에 두면 빌드(tsc)가 playwright-core 를 못 찾아요. 여기 두면 main2/node_modules → 맨 위 node_modules 순서로 찾아요.
// 크롬으로 페이지를 열고 axe-core 로 WCAG 2.2 AA 검사를 한 뒤, 결과와 페이지 전체 캡처(jpg)를 돌려줘요.
// 크롬을 어디서 가져올지(이 컴퓨터의 크롬 / 서버용 크롬)는 부르는 쪽이 정해서 browser 로 넘겨요.
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { Browser, Page } from 'playwright-core'

/** 캡처 크기: 화면 속 가짜 사이트와 같은 비율(734×557)을 데스크톱 폭 1440 으로 */
export const VIEWPORT = { width: 1440, height: 1093 }
/** 페이지 전체 캡처 최대 높이 — 백엔드와 같은 기준(16000px). 그 아래 요소는 위치 박스 없이 목록에만 나와요 */
export const MAX_CAPTURE_H = 16_000
const GOTO_TIMEOUT_MS = 25_000

export interface ScanOptions {
  /** axe-core 스크립트 내용 (axe.min.js) */
  axeSource: string
  /** 저장해 둔 로그인 상태 파일 (Playwright storageState) — 개발 서버에서만 */
  storageState?: string
  /** 공개 서버: 내부망 · 이 서버 자신(localhost 등) 주소는 열지 않아요 */
  publicOnly?: boolean
  /** 캡처 이미지 크기 한도(바이트) — 넘으면 화질 · 높이를 줄여 다시 찍어요 (배포 서버의 응답 크기 제한) */
  maxShotBytes?: number
}

/** 검사 결과 (src/shared/api/liveProxy.ts 의 ScanResult 에서 screenshotUrl 을 뺀 것) */
export type ScanData = Awaited<ReturnType<typeof runAxe>> & { url: string; links: string[] }

/** 사람이 읽을 오류 문구 */
export function friendlyError(err: unknown) {
  const text = err instanceof Error ? err.message : String(err)
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND/.test(text)) return '사이트를 찾지 못했어요. 주소를 확인해 주세요.'
  if (/ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_ADDRESS_UNREACHABLE/.test(text)) return '사이트에 연결하지 못했어요. 주소를 확인해 주세요.'
  if (/ERR_CERT|SSL/.test(text)) return '사이트 보안 인증서에 문제가 있어 열 수 없어요.'
  if (/Timeout/i.test(text)) return '페이지가 25초 안에 열리지 않았어요. 잠시 후 다시 시도해 주세요.'
  if (/ERR_BLOCKED_BY_CLIENT/.test(text)) return '내 컴퓨터 · 내부망 주소로 옮겨 가는 페이지라 검사할 수 없어요.'
  return text.split('\n')[0] || '검사하지 못했어요.'
}

/* ───────── 공개 서버에서 내부망 주소 막기 ───────── */

function isPrivateIp(ip: string): boolean {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number)
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || // 통신사 내부망
      (a === 169 && b === 254) || // 클라우드 메타데이터 · 링크 로컬
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    )
  }
  const v6 = ip.toLowerCase()
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6)
}

/** 주소만 보고 바로 알 수 있는 내부 주소 (localhost · 사설 IP) */
function isBlockedHost(hostname: string) {
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true
  return isIP(h) !== 0 && isPrivateIp(h)
}

/** 도메인이 가리키는 IP 까지 확인해서 내부망이면 거절 */
async function assertPublicHost(hostname: string) {
  if (isBlockedHost(hostname)) throw new Error('내 컴퓨터 · 내부망 주소는 배포된 검사에서 열 수 없어요. 인터넷에 공개된 주소를 넣어 주세요.')
  const h = hostname.replace(/^\[|\]$/g, '')
  if (isIP(h)) return
  const addrs = await lookup(h, { all: true })
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error('이 주소는 내부망을 가리켜서 검사할 수 없어요.')
}

/* ───────── 같은 사이트의 다른 페이지 ───────── */

/** 파일 내려받기·이미지 같은, 페이지가 아닌 링크 */
const NOT_A_PAGE = /\.(pdf|zip|rar|7z|gz|dmg|exe|apk|jpe?g|png|gif|webp|svg|ico|mp3|mp4|mov|avi|webm|docx?|xlsx?|pptx?|hwp|csv|txt|xml|json|rss)$/i
/** 눌렀을 때 상태를 바꿀 수 있는 링크는 따라가지 않아요 */
const SIDE_EFFECT = /log-?out|sign-?out|delete|remove|unsubscribe/i

/**
 * 페이지 안 링크 중 "같은 사이트의 다른 페이지"만 골라요. (여러 페이지 검사 · 자동으로 찾기)
 * 같은 출처(프로토콜+도메인+포트) · #해시 제거 · 중복 제거 · 지금 페이지 제외 · 최대 50개
 */
export function sameSiteLinks(links: string[], pageUrl: string): string[] {
  const base = new URL(pageUrl)
  const self = base.origin + base.pathname.replace(/\/$/, '') + base.search
  const out: string[] = []
  const seen = new Set([self])
  for (const href of links) {
    let u: URL
    try {
      u = new URL(href)
    } catch {
      continue
    }
    if (u.origin !== base.origin || NOT_A_PAGE.test(u.pathname) || SIDE_EFFECT.test(u.pathname)) continue
    u.hash = ''
    const key = u.origin + u.pathname.replace(/\/$/, '') + u.search
    if (seen.has(key)) continue
    seen.add(key)
    out.push(key)
    if (out.length >= 50) break
  }
  return out
}

/* ───────── 검사 ───────── */

/** axe-core 검사 + 문제 요소 위치 */
function runAxe(page: Page) {
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run: (ctx: Document, opts: unknown) => Promise<any> } } // eslint-disable-line @typescript-eslint/no-explicit-any
    window.scrollTo(0, 0)
    const r = await w.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations'],
    })
    const rectOf = (target: unknown[]) => {
      try {
        const sel = target[0]
        if (typeof sel !== 'string') return null
        const el = document.querySelector(sel)
        if (!el) return null
        const b = el.getBoundingClientRect()
        if (!b.width && !b.height) return null
        return { x: b.left + window.scrollX, y: b.top + window.scrollY, w: b.width, h: b.height }
      } catch {
        return null
      }
    }
    return {
      title: document.title,
      passes: r.passes.length,
      incomplete: r.incomplete.length,
      // 여러 페이지 검사의 "자동으로 찾기"용 — 페이지 안 링크 (거르기는 sameSiteLinks 에서)
      links: Array.from(document.querySelectorAll('a[href]'), (a) => (a as HTMLAnchorElement).href).slice(0, 500),
      textLength: document.body ? document.body.innerText.trim().length : 0,
      elementCount: document.body ? document.body.querySelectorAll('*').length : 0,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      violations: r.violations.map((v: any) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        description: v.description,
        helpUrl: v.helpUrl,
        tags: v.tags,
        nodeCount: v.nodes.length,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        nodes: v.nodes.slice(0, 30).map((n: any) => ({
          target: n.target,
          html: String(n.html || '').slice(0, 300),
          failureSummary: String(n.failureSummary || '').slice(0, 500),
          rect: rectOf(n.target),
        })),
      })),
    }
  })
}

/** 페이지를 열어 검사하고, 결과 · 캡처(jpg) · 캡처 높이를 돌려줘요 */
export async function scanUrl(browser: Browser, target: string, opts: ScanOptions): Promise<{ data: ScanData; shot: Buffer; captureHeight: number }> {
  const u = new URL(target)
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('http/https 주소만 검사할 수 있어요.')
  if (opts.publicOnly) await assertPublicHost(u.hostname)

  // 화면 없는 크롬이라고 밝히면 막는 사이트가 있어 일반 크롬처럼 보이게 합니다
  const userAgent = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    locale: 'ko-KR',
    userAgent,
    ...(opts.storageState ? { storageState: opts.storageState } : {}),
  })
  try {
    // 공개 서버: 페이지가 내부 주소(localhost · 사설 IP)로 요청하거나 옮겨 가는 것도 막아요
    if (opts.publicOnly) {
      await context.route('**/*', (route) => {
        let host = ''
        try {
          host = new URL(route.request().url()).hostname
        } catch {
          /* data: 등 */
        }
        return host && isBlockedHost(host) ? route.abort('blockedbyclient') : route.continue()
      })
    }
    const page = await context.newPage()

    const response = await page.goto(u.href, { waitUntil: 'load', timeout: GOTO_TIMEOUT_MS })
    if (response && response.status() >= 400) {
      throw new Error(`페이지를 불러오지 못했어요. (응답 코드 ${response.status()}${response.status() === 403 ? ' · 봇 접근을 막는 사이트일 수 있어요' : ''})`)
    }
    if (opts.publicOnly) await assertPublicHost(new URL(page.url()).hostname)
    // SPA 가 데이터를 받아 다 그릴 때까지 조금 더 (최대 5초)
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
    await page.waitForTimeout(500)
    // 페이지 전체 캡처 전에 끝까지 한 번 내려 봅니다 — 스크롤해야 불러오는(lazy) 이미지·내용이 그려지게
    await page
      .evaluate(async (maxH) => {
        const step = Math.round(window.innerHeight * 0.9)
        for (let y = 0; y < Math.min(document.documentElement.scrollHeight, maxH); y += step) {
          window.scrollTo(0, y)
          await new Promise((r) => setTimeout(r, 80))
        }
        window.scrollTo(0, 0)
      }, MAX_CAPTURE_H)
      .catch(() => {})
    await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => {})

    await page.addScriptTag({ content: opts.axeSource })
    const result = await runAxe(page)

    // 첫 화면만이 아니라 페이지 전체(최대 16000px)를 찍습니다 — 아래쪽 문제의 위치도 캡처에 보이게
    const pageHeight = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0))
    let captureHeight = Math.min(Math.max(pageHeight, VIEWPORT.height), MAX_CAPTURE_H)
    const take = (height: number, quality: number) =>
      page.screenshot({ type: 'jpeg', quality, fullPage: true, clip: { x: 0, y: 0, width: VIEWPORT.width, height } })
    let shot = await take(captureHeight, 70)
    // 크기 한도가 있으면: 화질을 먼저 낮추고, 그래도 크면 캡처 높이를 줄여요 (그 아래 요소는 목록에만 나와요)
    const max = opts.maxShotBytes
    if (max) {
      if (shot.length > max) shot = await take(captureHeight, 45)
      for (let i = 0; i < 3 && shot.length > max && captureHeight > VIEWPORT.height; i++) {
        captureHeight = Math.max(VIEWPORT.height, Math.floor((captureHeight * max * 0.85) / shot.length))
        shot = await take(captureHeight, 45)
      }
      if (shot.length > max) throw new Error('페이지 캡처가 너무 커서 결과를 보내지 못했어요.')
    }

    const { links, ...rest } = result
    return { data: { ...rest, url: page.url(), links: sameSiteLinks(links, page.url()) }, shot, captureHeight }
  } finally {
    await context.close().catch(() => {})
  }
}
