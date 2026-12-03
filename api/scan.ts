// [배포 버전 · Vercel 서버 함수] GET /api/scan?url=… → 검사 결과 JSON (src/shared/api/liveProxy.ts 의 ScanResult) 또는 { error }
// 개발 서버의 /__inspect/scan 과 같은 검사(main2/server/scan.ts)를 Vercel 서버에서 해요.
//  - Vercel 에는 크롬이 없어서 서버용 크롬(@sparticuz/chromium)을 써요.
//  - 캡처를 파일로 둘 곳이 없어서 결과 안에 이미지(data:image/jpeg)로 담아 보내요 → 화면이 브라우저(IndexedDB)에 저장해요.
//  - 누구나 부를 수 있는 공개 주소라서 내 컴퓨터 · 내부망 주소(localhost, 사설 IP)는 열지 않아요 (publicOnly).
//  - 로그인해야 보이는 사이트(로그인 창 열기)는 개발 서버에서만 돼요.
import chromium from '@sparticuz/chromium'
import axe from 'axe-core'
import { chromium as playwright, type Browser } from 'playwright-core'
import { friendlyError, scanUrl } from '../main2/server/scan.js'

/** Vercel 응답 크기 한도(4.5MB) 안에 들어가게 — 캡처는 base64 로 1.33배가 되고, 검사 결과 글자도 같이 가요 */
const MAX_SHOT_BYTES = 2_400_000

// 같은 서버가 이어서 불리면 크롬을 다시 켜지 않고 써요
let browserPromise: Promise<Browser> | null = null
function getBrowser() {
  browserPromise ??= chromium
    .executablePath()
    .then((executablePath) => playwright.launch({ executablePath, args: chromium.args, headless: true }))
    .then((browser) => {
      browser.on('disconnected', () => (browserPromise = null))
      return browser
    })
    .catch((e) => {
      browserPromise = null
      throw e
    })
  return browserPromise
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function GET(request: Request) {
  const target = new URL(request.url).searchParams.get('url') ?? ''
  try {
    const browser = await getBrowser()
    const { data, shot, captureHeight } = await scanUrl(browser, target, { axeSource: axe.source, publicOnly: true, maxShotBytes: MAX_SHOT_BYTES })
    return json({ ...data, screenshotUrl: `data:image/jpeg;base64,${shot.toString('base64')}`, captureHeight })
  } catch (err) {
    return json({ error: friendlyError(err) }, 400)
  }
}
