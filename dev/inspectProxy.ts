// [개발 서버 전용] 실제 URL 접근성 검사 서버.
// 개발 서버가 이 컴퓨터의 크롬을 화면 없이(headless) 띄워 페이지를 열고, axe-core 로 WCAG 2.2 AA 검사를 합니다.
// 검사 자체는 main2/server/scan.ts — 배포 버전(Vercel)의 api/scan.ts 도 같은 코드로 검사해요.
//
//  - 진짜 브라우저에서 열기 때문에 React/Vite 같은 SPA, 지연 로딩, CORS 문제 없이 그대로 그려집니다.
//  - 검사 화면을 페이지 전체(폭 1440, 최대 16000px)로 찍어 node_modules/.a11y-shots/ 에 저장 → 미리보기·이슈 상세 캡처로 씁니다.
//  - 크롬이 없으면 오류 메시지로 알려 줍니다. (playwright-core 는 브라우저를 내려받지 않음)
//
// 앱이 쓰는 주소
//   GET  /__inspect/config         → { ok: true }   개발 서버인지 확인
//   GET  /__inspect/scan?url=…     → 검사 결과 JSON (shared/api/liveProxy.ts 의 ScanResult) 또는 { error }
//                                    links: 같은 사이트의 다른 페이지 주소 (여러 페이지 검사 · 자동으로 찾기)
//                                    여러 페이지 검사는 앱이 이 주소를 페이지마다 한 번씩 부릅니다
//   GET  /__inspect/shot/<파일>.jpg → 검사 화면 캡처
//
// 로그인해야 보이는 사이트 (사이트(출처)마다 로그인 상태를 한 번 저장해 두고, 검사할 때 자동으로 써요)
//   GET  /__inspect/login/status?url=…  → { saved, savedAt? }
//   POST /__inspect/login/start?url=…   → 화면이 보이는 크롬 창을 띄워 사용자가 직접 로그인 → 창을 닫으면 저장 → { ok, savedAt }
//   POST /__inspect/login/clear?url=…   → 저장한 로그인 상태 지우기
//   · 비밀번호는 저장하지 않고 쿠키 · 저장소 상태(Playwright storageState)만 node_modules/.a11y-auth/ 에 둬요 (이 컴퓨터 안 · git 에 안 올라감)
//   · Oreum(다른 포트의 localhost)에서 부를 수 있게 이 주소들만 localhost 출처에 CORS 를 열어 둬요
//
// 백엔드가 붙으면(VITE_API_MODE=http) 이 서버는 쓰이지 않습니다.
import { mkdirSync, readFileSync, existsSync, statSync, unlinkSync } from 'node:fs'
import { unlink, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import type { Browser } from 'playwright-core'
import { friendlyError as scanError, scanUrl } from '../main2/server/scan.ts'

const require = createRequire(import.meta.url)
const GOTO_TIMEOUT_MS = 25_000
const SHOT_DIR = join(process.cwd(), 'node_modules', '.a11y-shots')
const AUTH_DIR = join(process.cwd(), 'node_modules', '.a11y-auth')
/** 로그인 창을 열어 두고 기다리는 최대 시간 */
const LOGIN_WAIT_MS = 15 * 60_000
/** 저장한 로그인 상태를 쓰는 기간 — 지나면 파일을 지우고 다시 로그인해야 해요 (오래된 로그인 정보가 컴퓨터에 남지 않게) */
const AUTH_TTL_MS = 24 * 60 * 60_000
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

/** 사이트(출처)마다 로그인 상태 파일 하나 — 'https://a.com:8080' → https___a_com_8080.json */
function authFile(pageUrl: string) {
  return join(AUTH_DIR, `${new URL(pageUrl).origin.replace(/[^\w]/g, '_')}.json`)
}

/**
 * localhost 의 다른 포트(Oreum 등)에서만 로그인 주소를 부를 수 있게.
 * 다른 사이트(인터넷의 아무 페이지)가 몰래 부르면 출처(Origin)가 붙어 오니 거절해요. 끝냈으면(거절 · OPTIONS) true
 */
function allowLocalOrigin(req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin
  if (origin && !LOCAL_ORIGIN.test(origin)) {
    res.statusCode = 403
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: '이 컴퓨터(localhost)의 화면에서만 쓸 수 있어요.' }))
    return true
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Vary', 'Origin')
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return true
  }
  return false
}

/** 요청 주소의 ?url= 을 http/https 주소로 확인 */
function targetOf(req: IncomingMessage) {
  const u = new URL(new URL(req.url ?? '/', 'http://localhost').searchParams.get('url') ?? '')
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('http/https 주소만 쓸 수 있어요.')
  return u
}

/** 저장한 로그인 상태 파일 — 기간(AUTH_TTL_MS)이 지났으면 지우고 없는 것으로 */
function freshAuth(file: string): string | undefined {
  if (!existsSync(file)) return undefined
  if (Date.now() - statSync(file).mtimeMs > AUTH_TTL_MS) {
    try {
      unlinkSync(file)
    } catch {
      /* 지우지 못해도 쓰지는 않아요 */
    }
    return undefined
  }
  return file
}
const savedAt = (file: string) => (freshAuth(file) ? statSync(file).mtime.toISOString() : undefined)

/**
 * [모든 /__inspect 주소] 인터넷의 다른 사이트가 이 컴퓨터의 검사 서버를 몰래 부르지 못하게 막아요.
 *  - 브라우저는 요청마다 어디서 왔는지(Sec-Fetch-Site)를 붙여요: 다른 사이트에서 온 것(cross-site)은 거절
 *  - 출처(Origin)가 붙어 왔는데 localhost 가 아니면 거절
 *  (이 컴퓨터의 화면 · 주소창 · 터미널에서 부르는 건 그대로 돼요. 개발 서버는 원래 이 컴퓨터에서만 열려요)
 */
function blockOtherSites(req: IncomingMessage, res: ServerResponse) {
  const site = req.headers['sec-fetch-site']
  const origin = req.headers.origin
  if (site === 'cross-site' || (origin && !LOCAL_ORIGIN.test(origin))) {
    res.statusCode = 403
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: '이 컴퓨터(localhost)의 화면에서만 쓸 수 있어요.' }))
    return true
  }
  return false
}

function friendlyError(err: unknown) {
  const text = err instanceof Error ? err.message : String(err)
  if (/Executable doesn't exist|Chromium distribution 'chrome' is not found|Failed to launch/i.test(text))
    return '실제 검사를 하려면 이 컴퓨터에 Google Chrome 이 설치돼 있어야 해요.'
  return scanError(err)
}

export function inspectProxy(): Plugin {
  return {
    name: 'a11y-inspect-server',
    apply: 'serve',
    configureServer(server) {
      const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
      mkdirSync(SHOT_DIR, { recursive: true })

      let browserPromise: Promise<Browser> | null = null
      const getBrowser = () => {
        browserPromise ??= import('playwright-core')
          .then(({ chromium }) => chromium.launch({ channel: 'chrome', headless: true }))
          .catch((e) => {
            browserPromise = null
            throw e
          })
        return browserPromise
      }
      server.httpServer?.once('close', () => {
        browserPromise?.then((b) => b.close()).catch(() => {})
      })

      // 맨 앞에서 다른 사이트의 요청을 막아요 (아래 모든 /__inspect 주소에 적용)
      server.middlewares.use('/__inspect', (req, res, next) => {
        if (!blockOtherSites(req, res)) next()
      })

      /* ───────── 로그인해야 보이는 사이트 ───────── */
      mkdirSync(AUTH_DIR, { recursive: true })
      let loginBusy = false

      server.middlewares.use('/__inspect/login/status', (req, res) => {
        if (allowLocalOrigin(req, res)) return
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        try {
          const at = savedAt(authFile(targetOf(req).href))
          res.end(JSON.stringify({ saved: !!at, savedAt: at, busy: loginBusy }))
        } catch (err) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: friendlyError(err) }))
        }
      })

      server.middlewares.use('/__inspect/login/clear', async (req, res) => {
        if (allowLocalOrigin(req, res)) return
        res.setHeader('Content-Type', 'application/json')
        try {
          if (req.method !== 'POST') throw new Error('POST 로 불러 주세요.')
          await unlink(authFile(targetOf(req).href)).catch(() => {})
          res.end(JSON.stringify({ ok: true }))
        } catch (err) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: friendlyError(err) }))
        }
      })

      // 이 컴퓨터의 다른 화면(Oreum 등)이 "지금 내 로그인 상태"를 넘겨줘요 → 로그인 창 없이 그 상태로 검사
      // 보안: 보낸 화면(Origin)과 검사할 사이트가 같은 localhost 출처일 때만 받아요 — 자기 저장소만 넘길 수 있어요
      server.middlewares.use('/__inspect/login/import', async (req, res) => {
        if (allowLocalOrigin(req, res)) return
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        try {
          if (req.method !== 'POST') throw new Error('POST 로 불러 주세요.')
          const u = targetOf(req)
          // 이 컴퓨터에서 켠 화면(localhost)이 자기 로그인만 넘길 수 있어요 — 인터넷 사이트의 로그인은 받지 않아요
          if (!LOCAL_ORIGIN.test(u.origin)) throw new Error('이 컴퓨터(localhost)의 화면만 로그인 상태를 넘길 수 있어요.')
          if (!req.headers.origin || req.headers.origin !== u.origin) throw new Error('검사할 사이트의 화면에서만 로그인 상태를 넘길 수 있어요.')
          let raw = ''
          for await (const chunk of req) {
            raw += chunk
            if (raw.length > 2_000_000) throw new Error('넘긴 내용이 너무 커요.')
          }
          const body = JSON.parse(raw || '{}') as { localStorage?: { name?: unknown; value?: unknown }[] }
          const localStorage = (body.localStorage ?? [])
            .filter((x): x is { name: string; value: string } => typeof x.name === 'string' && typeof x.value === 'string')
            .slice(0, 200)
          const file = authFile(u.href)
          await writeFile(file, JSON.stringify({ cookies: [], origins: [{ origin: u.origin, localStorage }] }))
          res.end(JSON.stringify({ ok: true, savedAt: savedAt(file) }))
        } catch (err) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: friendlyError(err) }))
        }
      })

      // 화면이 보이는 크롬 창에서 사용자가 직접 로그인 → 창을 닫으면 그 상태를 저장
      server.middlewares.use('/__inspect/login/start', async (req, res) => {
        if (allowLocalOrigin(req, res)) return
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        if (req.method !== 'POST') return void res.writeHead(405).end(JSON.stringify({ error: 'POST 로 불러 주세요.' }))
        if (loginBusy) return void res.writeHead(409).end(JSON.stringify({ error: '이미 로그인 창이 열려 있어요. 그 창에서 로그인한 뒤 닫아 주세요.' }))
        loginBusy = true
        let headed: Browser | undefined
        let timer: ReturnType<typeof setInterval> | undefined
        try {
          const u = targetOf(req)
          const file = authFile(u.href)
          const { chromium } = await import('playwright-core')
          headed = await chromium.launch({ channel: 'chrome', headless: false })
          const context = await headed.newContext({ viewport: null, locale: 'ko-KR', ...(freshAuth(file) ? { storageState: file } : {}) })
          const page = await context.newPage()
          // 창을 닫은 뒤에는 상태를 읽을 수 없어서, 열려 있는 동안 자주 저장해 둬요
          let saves = 0
          const save = () =>
            context
              .storageState({ path: file })
              .then(() => void saves++)
              .catch(() => {})
          timer = setInterval(save, 1500)
          page.on('framenavigated', () => void save())
          await page.goto(u.href, { timeout: GOTO_TIMEOUT_MS }).catch(() => {})
          // 사용자가 창(마지막 탭)을 닫거나, 너무 오래 걸리면 끝
          await Promise.race([
            new Promise<void>((resolve) => {
              headed!.on('disconnected', () => resolve())
              context.on('page', (p) => p.on('close', () => context.pages().length === 0 && resolve()))
              page.on('close', () => context.pages().length === 0 && resolve())
            }),
            new Promise<void>((resolve) => setTimeout(resolve, LOGIN_WAIT_MS)),
          ])
          clearInterval(timer)
          await save()
          res.end(JSON.stringify({ ok: saves > 0, savedAt: savedAt(file) }))
        } catch (err) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: friendlyError(err) }))
        } finally {
          clearInterval(timer)
          loginBusy = false
          await headed?.close().catch(() => {})
        }
      })

      server.middlewares.use('/__inspect/config', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: true }))
      })

      server.middlewares.use('/__inspect/shot/', (req, res) => {
        const name = (req.url ?? '').replace(/^\//, '').split('?')[0]
        const file = join(SHOT_DIR, name)
        if (!/^[\w-]+\.jpg$/.test(name) || !existsSync(file)) return void res.writeHead(404).end()
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=31536000, immutable' })
        res.end(readFileSync(file))
      })

      server.middlewares.use('/__inspect/scan', async (req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        const target = new URL(req.url ?? '/', 'http://localhost').searchParams.get('url') ?? ''
        try {
          const browser = await getBrowser()
          // 이 사이트에 저장해 둔 로그인 상태가 있으면 로그인된 채로 열어요 (/__inspect/login/start)
          let storageState: string | undefined
          try {
            storageState = freshAuth(authFile(target))
          } catch {
            /* 주소가 잘못됐으면 scanUrl 이 알려 줘요 */
          }
          const { data, shot, captureHeight } = await scanUrl(browser, target, { axeSource, storageState })
          // 캡처는 이 컴퓨터에 파일로 두고 주소만 돌려줘요
          const shotName = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`
          await writeFile(join(SHOT_DIR, shotName), shot)
          res.end(JSON.stringify({ ...data, screenshotUrl: `/__inspect/shot/${shotName}`, captureHeight }))
        } catch (err) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: friendlyError(err) }))
        }
      })
    },
  }
}
