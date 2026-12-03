// 실제 페이지 검사를 검사 서버에 맡깁니다. 크롬을 화면 없이 띄워 페이지를 열고 axe-core 로 검사한 뒤, 결과와 화면 캡처를 돌려줘요.
//  - 개발 서버(npm run dev): 이 컴퓨터의 크롬 — dev/inspectProxy.ts 의 /__inspect/scan
//  - 배포 버전(Vercel): Vercel 서버의 크롬 — api/scan.ts 의 /api/scan
//    캡처가 이미지(data:)로 와서 이 브라우저(IndexedDB)에 따로 저장해요 — shotStore.ts
import { saveShot } from './shotStore'

const LOCAL = import.meta.env.DEV
const CONFIG_URL = '/__inspect/config'
const SCAN_URL = LOCAL ? '/__inspect/scan' : '/api/scan'
/** 배포 서버는 처음 부를 때 크롬을 켜느라 조금 더 걸려요 */
const SCAN_TIMEOUT_MS = LOCAL ? 60_000 : 90_000
const NOT_DEV = '실제 페이지 검사 서버에 연결하지 못했어요. 개발 중이면 npm run dev 로 켜 주세요.'

let devCheck: Promise<void> | null = null

/** 검사 서버가 있는지 확인. 개발 서버는 /__inspect/config 로 확인하고, 배포 버전은 /api/scan 이 늘 있어요 */
export function ensureDevProxy(): Promise<void> {
  if (!LOCAL) return Promise.resolve()
  devCheck ??= fetch(CONFIG_URL)
    .then((r) => (r.ok ? undefined : Promise.reject(new Error())))
    .catch(() => {
      devCheck = null
      throw new Error(NOT_DEV)
    })
  return devCheck
}

export interface AxeNode {
  target: unknown[]
  html: string
  failureSummary: string
  rect: { x: number; y: number; w: number; h: number } | null
}
export interface AxeViolation {
  id: string
  impact: 'critical' | 'serious' | 'moderate' | 'minor' | null
  help: string
  description: string
  helpUrl: string
  tags: string[]
  nodes: AxeNode[]
  nodeCount: number
}
export interface ScanResult {
  /** 리다이렉트까지 반영한 최종 주소 */
  url: string
  title: string
  passes: number
  incomplete: number
  /** 보이는 글자 수 · 요소 수 — 페이지가 제대로 그려졌는지 판단 */
  textLength: number
  elementCount: number
  /** 검사한 화면 크기 */
  viewport?: { w: number; h: number }
  /** 검사 화면 캡처 (1440×1093 jpg) */
  screenshotUrl?: string
  /** 캡처 이미지 높이(페이지 px, 최대 16000). 이보다 아래 요소는 캡처에 없어요 */
  captureHeight?: number
  /** 같은 사이트의 다른 페이지 주소 (최대 50개) — 여러 페이지 검사 · 자동으로 찾기 */
  links?: string[]
  violations: AxeViolation[]
}

/** 검사 서버에 실제 페이지 검사를 요청합니다 (보통 5~15초) */
export async function scanPage(url: string): Promise<ScanResult> {
  await ensureDevProxy()
  let r: Response
  try {
    r = await fetch(`${SCAN_URL}?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(SCAN_TIMEOUT_MS) })
  } catch {
    throw new Error(`페이지 검사가 ${SCAN_TIMEOUT_MS / 1000}초 안에 끝나지 않았어요. 잠시 후 다시 시도해 주세요.`)
  }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || (r.status === 504 ? '페이지 검사가 너무 오래 걸려서 멈췄어요. 잠시 후 다시 시도해 주세요.' : '검사하지 못했어요.'))
  const result = data as ScanResult
  // 배포 버전: 캡처 이미지는 IndexedDB 에, 검사 기록에는 짧은 주소만 (저장하지 못하면 캡처 없이 결과만)
  if (result.screenshotUrl?.startsWith('data:')) result.screenshotUrl = await saveShot(result.screenshotUrl).catch(() => undefined)
  return result
}
