// live 모드 — 개발 서버가 크롬(headless)으로 실제 URL 을 열어 axe-core(WCAG 2.2 AA)로 검사합니다.
// axe 결과(규칙 위반) 하나 = 이슈 하나. 문제 요소들은 selectors / 캡처 오버레이가 됩니다.
import type { ApiClient } from './client'
import { MAX_PAGES, type Category, type Inspection, type InspectProgress, type Issue, type IssueOverlay, type PageCapture, type Severity, type Team } from './types'
import { mockApi } from './mock'
import { scanPage, type AxeViolation, type ScanResult } from './liveProxy'
import { CAPTURE_H, CAPTURE_W } from '@/shared/mocks/scan'

/** 검사 화면 폭(1440) → 캡처(734px) 좌표로 줄이는 비율 */
const VIEWPORT_W = 1440
/** 예전 검사 서버(첫 화면만 찍던 때)의 캡처 높이 — captureHeight 가 없는 결과용 */
const FIRST_SCREEN_H = (CAPTURE_H / CAPTURE_W) * VIEWPORT_W
const SCALE = CAPTURE_W / VIEWPORT_W

/** 자주 나오는 axe 규칙의 한국어 문구. 없으면 axe 의 영어 설명을 그대로 씁니다 */
const KO: Record<string, { title: string; impact: string; team?: Team }> = {
  'color-contrast': { title: '글자와 배경의 색 대비가 부족해요', impact: '저시력 사용자는 글자를 읽기 어려워요', team: 'design' },
  'color-contrast-enhanced': { title: '글자 색 대비가 강화 기준에 못 미쳐요', impact: '저시력 사용자는 글자를 읽기 어려워요', team: 'design' },
  'link-in-text-block': { title: '본문 속 링크가 색으로만 구분돼요', impact: '색을 구분하기 어려운 사용자는 링크를 찾기 어려워요', team: 'design' },
  'image-alt': { title: '이미지에 설명이 없어요', impact: '화면낭독기 사용자는 이미지 내용을 알 수 없어요' },
  'input-image-alt': { title: '이미지 버튼에 설명이 없어요', impact: '화면낭독기 사용자는 버튼이 무엇인지 알 수 없어요' },
  'svg-img-alt': { title: 'SVG 그림에 설명이 없어요', impact: '화면낭독기 사용자는 그림 내용을 알 수 없어요' },
  'role-img-alt': { title: '그림 역할 요소에 설명이 없어요', impact: '화면낭독기 사용자는 그림 내용을 알 수 없어요' },
  'area-alt': { title: '이미지 맵 영역에 설명이 없어요', impact: '화면낭독기 사용자는 링크가 어디로 가는지 알 수 없어요' },
  'object-alt': { title: '삽입된 콘텐츠에 설명이 없어요', impact: '화면낭독기 사용자는 내용을 알 수 없어요' },
  'button-name': { title: '버튼에 이름이 없어요', impact: '화면낭독기가 "버튼"이라고만 읽어요' },
  'link-name': { title: '링크에 이름이 없어요', impact: '화면낭독기 사용자는 링크가 어디로 가는지 알 수 없어요' },
  label: { title: '입력칸에 이름표가 없어요', impact: '화면낭독기가 "편집창"이라고만 읽어요' },
  'select-name': { title: '선택 상자에 이름표가 없어요', impact: '화면낭독기 사용자는 무엇을 고르는지 알 수 없어요' },
  'aria-input-field-name': { title: 'ARIA 입력칸에 이름이 없어요', impact: '화면낭독기 사용자는 무엇을 입력하는지 알 수 없어요' },
  'autocomplete-valid': { title: '자동 완성 속성이 올바르지 않아요', impact: '보조 기술이 입력값을 채워 줄 수 없어요' },
  'html-has-lang': { title: '페이지 언어가 지정되지 않았어요', impact: '화면낭독기가 한국어를 다른 언어 발음으로 읽을 수 있어요' },
  'html-lang-valid': { title: '페이지 언어 값이 올바르지 않아요', impact: '화면낭독기가 엉뚱한 발음으로 읽을 수 있어요' },
  'document-title': { title: '페이지 제목이 없어요', impact: '여러 탭을 열면 어느 페이지인지 알 수 없어요' },
  'frame-title': { title: '프레임에 제목이 없어요', impact: '화면낭독기 사용자는 프레임 내용을 짐작할 수 없어요' },
  'meta-viewport': { title: '확대가 막혀 있어요', impact: '저시력 사용자가 화면을 키워 볼 수 없어요', team: 'frontend' },
  'aria-allowed-attr': { title: '허용되지 않은 ARIA 속성을 썼어요', impact: '보조 기술이 요소를 잘못 읽을 수 있어요' },
  'aria-required-attr': { title: '필수 ARIA 속성이 빠졌어요', impact: '보조 기술이 요소 상태를 알 수 없어요' },
  'aria-valid-attr-value': { title: 'ARIA 속성 값이 올바르지 않아요', impact: '보조 기술이 요소를 잘못 읽을 수 있어요' },
  'aria-hidden-focus': { title: '숨긴 요소에 포커스가 가요', impact: '키보드 사용자가 보이지 않는 곳으로 이동해요' },
  'nested-interactive': { title: '누를 수 있는 요소가 겹쳐 있어요', impact: '화면낭독기·키보드 사용자가 안쪽 요소에 갈 수 없어요' },
  'scrollable-region-focusable': { title: '스크롤 영역에 키보드로 갈 수 없어요', impact: '키보드 사용자는 안의 내용을 볼 수 없어요' },
  list: { title: '목록 구조가 올바르지 않아요', impact: '화면낭독기가 항목 수를 잘못 알려 줘요' },
  listitem: { title: '목록 항목이 목록 밖에 있어요', impact: '화면낭독기가 목록으로 읽지 못해요' },
  'definition-list': { title: '정의 목록 구조가 올바르지 않아요', impact: '화면낭독기가 내용을 잘못 묶어 읽어요' },
  'duplicate-id-aria': { title: 'ARIA 가 가리키는 id 가 중복돼요', impact: '보조 기술이 엉뚱한 요소를 연결해 읽어요' },
  'target-size': { title: '누르는 영역이 너무 작아요', impact: '손 떨림이 있거나 터치하는 사용자가 누르기 어려워요', team: 'design' },
}

function categoryOf(id: string): Category {
  if (/contrast|link-in-text-block/.test(id)) return '색 대비'
  if (/alt$|^button-name$|^svg-img|^role-img|^frame-title/.test(id)) return '대체 텍스트'
  if (/^label|select-name|input-field-name|autocomplete|form-field/.test(id)) return '폼 레이블'
  if (/^link-name|identical-links/.test(id)) return '링크'
  if (/focus|tabindex|scrollable|nested-interactive|accesskeys|target-size/.test(id)) return '키보드'
  return '문서 구조'
}

/** axe 태그 wcag143 → 'WCAG 1.4.3' */
function wcagOf(tags: string[]) {
  for (const t of tags) {
    const m = t.match(/^wcag(\d)(\d)(\d+)$/)
    if (m) return `WCAG ${m[1]}.${m[2]}.${m[3]}`
  }
  return 'WCAG 2.2 AA'
}

const selectorOf = (target: unknown[]) => target.map((t) => (Array.isArray(t) ? t.join(' ') : String(t))).join(' ')

/** 페이지 경로 (예: /pricing, /board?id=3). 여러 페이지 검사에서 페이지를 구분하는 이름 */
export function pathOf(url: string) {
  const u = new URL(url)
  return (u.pathname.replace(/\/$/, '') || '/') + u.search
}

/** 경로를 이슈 id 에 넣을 수 있게 (주소창에 그대로 쓸 수 있는 글자만) */
const slugOf = (page: string) => page.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root'

/**
 * multiPage: 여러 페이지 검사의 한 페이지 — 같은 규칙 위반이 페이지마다 따로 이슈가 되도록 id 에 경로를 넣어요.
 * (한 페이지 검사는 예전과 같은 id 를 써서, 재검사 때 해결 상태를 그대로 이어받아요)
 */
export function toInspection(projectId: string, requestedUrl: string, version: number, scan: ScanResult, multiPage = false): Inspection {
  const page = pathOf(scan.url || requestedUrl)
  const order: Severity[] = ['critical', 'serious', 'moderate', 'minor']
  const sorted = [...scan.violations].sort((a, b) => order.indexOf(a.impact ?? 'moderate') - order.indexOf(b.impact ?? 'moderate'))

  const overlays: IssueOverlay[] = []
  let label = 0
  const issues: Issue[] = sorted.map((v: AxeViolation, idx) => {
    const id = multiPage ? `${projectId}-${slugOf(page)}-${v.id}` : `${projectId}-${v.id}`
    const severity: Severity = v.impact ?? 'moderate'
    const ko = KO[v.id]
    const category = categoryOf(v.id)
    for (const n of v.nodes) {
      const r = n.rect
      // 캡처 이미지 안에 있는 요소는 페이지 어디에 있든 박스로 표시 (캡처는 페이지 전체, 최대 16000px)
      if (!r || r.y >= (scan.captureHeight ?? FIRST_SCREEN_H)) continue
      label += 1
      overlays.push({
        label,
        issueId: id,
        selector: selectorOf(n.target),
        page,
        x: Math.round(r.x * SCALE),
        y: Math.round(r.y * SCALE),
        w: Math.max(6, Math.round(r.w * SCALE)),
        h: Math.max(6, Math.round(r.h * SCALE)),
      })
    }
    return {
      id,
      no: idx + 1,
      title: ko?.title ?? v.help,
      impact: ko?.impact ?? v.description,
      category,
      severity,
      priority: severity === 'critical' ? 'high' : 'normal',
      wcag: wcagOf(v.tags),
      elements: v.nodeCount,
      selectors: v.nodes.slice(0, 10).map((n) => selectorOf(n.target)),
      page,
      comments: 0,
      status: 'unassigned',
      aiTeam: ko?.team ?? (category === '색 대비' ? 'design' : 'frontend'),
      version,
      // 첫 번째 문제 요소의 실제 HTML 과 axe 의 고치는 방법 안내
      detail: v.nodes[0]?.failureSummary || undefined,
      fixCode: v.nodes[0]?.html || undefined,
    }
  })

  // 화면이 거의 비어 있으면(로그인 필요·스크립트 오류 등) "이슈 0개"를 믿으면 안 돼요
  const warning =
    scan.textLength < 40
      ? `페이지 내용이 거의 보이지 않아요(글자 ${scan.textLength}자 · 요소 ${scan.elementCount}개). 로그인이 필요하거나 페이지가 제대로 열리지 않았을 수 있어서 결과가 정확하지 않을 수 있어요.`
      : undefined

  // 통과율 = 통과한 규칙 / (통과 + 위반 규칙)
  const ruleTotal = scan.passes + scan.violations.length
  const passRate = ruleTotal ? Math.round((scan.passes / ruleTotal) * 100) : 100

  return {
    id: `${projectId}-v${version}`,
    projectId,
    url: requestedUrl,
    version,
    scannedAt: new Date().toISOString(),
    standard: 'WCAG 2.2 AA',
    pages: [page],
    passRate,
    issues,
    overlays,
    source: 'live',
    capture: { url: scan.url || requestedUrl, title: scan.title, screenshotUrl: scan.screenshotUrl },
    needsReview: scan.incomplete,
    passedRules: scan.passes,
    warning,
  }
}

const SEVERITY_ORDER: Severity[] = ['critical', 'serious', 'moderate', 'minor']
const BLANK_PAGE = '페이지가 빈 화면으로 열려서 검사할 수 없었어요. 로그인이 필요한 페이지이거나 사이트가 외부 접근을 막고 있을 수 있어요.'

/** 페이지별 검사 결과를 한 번의 검사(버전)로 합칩니다 */
export function mergePages(
  projectId: string,
  requestedUrl: string,
  version: number,
  scans: ScanResult[],
  failedPages: { url: string; reason: string }[],
): Inspection {
  const parts = scans.map((s) => toInspection(projectId, s.url, version, s, true))
  const pages = parts.map((p) => p.pages[0])
  // 심각도 순 → 같은 심각도면 페이지 순서대로, 번호는 전체에서 다시 매김
  const issues = parts
    .flatMap((p) => p.issues)
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) || pages.indexOf(a.page) - pages.indexOf(b.page))
    .map((i, idx) => ({ ...i, no: idx + 1 }))

  const passes = scans.reduce((n, s) => n + s.passes, 0)
  const violated = scans.reduce((n, s) => n + s.violations.length, 0)
  const captures: Record<string, PageCapture> = {}
  parts.forEach((p) => {
    if (p.capture) captures[p.pages[0]] = p.capture
  })

  const warnings = [
    ...parts.filter((p) => p.warning).map((p) => `${p.pages[0]}: ${p.warning}`),
    ...(failedPages.length ? [`열지 못한 페이지 ${failedPages.length}개는 결과에서 빠졌어요 — ${failedPages.map((f) => `${pathOf(f.url)} (${f.reason})`).join(' · ')}`] : []),
  ]

  return {
    id: `${projectId}-v${version}`,
    projectId,
    url: requestedUrl,
    version,
    scannedAt: new Date().toISOString(),
    standard: 'WCAG 2.2 AA',
    pages,
    passRate: passes + violated ? Math.round((passes / (passes + violated)) * 100) : 100,
    issues,
    overlays: parts.flatMap((p) => p.overlays),
    source: 'live',
    capture: parts[0].capture,
    captures,
    failedPages: failedPages.length ? failedPages : undefined,
    needsReview: scans.reduce((n, s) => n + s.incomplete, 0),
    passedRules: passes,
    warning: warnings.length ? warnings.join('\n') : undefined,
  }
}

const pageKey = (u: string) => new URL(u).origin + pathOf(u)
/** 로그인 화면 주소처럼 보이는 경로 */
const LOGIN_PATH = /(^|\/)(log-?in|sign-?in|auth|account\/login)(\/|$)/i

/**
 * 같은 화면 틀에 내용만 다른 페이지인지 (자동으로 찾기에서 하나만 고르려고)
 *  - 가운데 칸 하나만 다름: /projects/a/inspection · /projects/b/inspection → 같은 틀
 *  - 마지막 칸만 다르면 둘 다 id 처럼 생겼을 때만: /requests/12 · /requests/13 → 같은 틀
 *    (/rooms/design · /rooms/front 처럼 이름이 다른 페이지는 다른 화면으로 봐요)
 */
function sameTemplate(a: string, b: string) {
  const ua = new URL(a)
  const ub = new URL(b)
  if (ua.origin !== ub.origin) return false
  const sa = ua.pathname.split('/').filter(Boolean)
  const sb = ub.pathname.split('/').filter(Boolean)
  if (sa.length !== sb.length || sa.length < 2) return false
  const diff = sa.flatMap((s, i) => (s !== sb[i] ? [i] : []))
  if (diff.length !== 1) return false
  const i = diff[0]
  const looksLikeId = (s: string) => /\d/.test(s) || /^[0-9a-f-]{16,}$/i.test(s)
  return i < sa.length - 1 || (looksLikeId(sa[i]) && looksLikeId(sb[i]))
}

/** 같은 주소(경로)를 두 번 검사하지 않도록 */
function uniqueByPath(urls: string[]) {
  const seen = new Set<string>()
  return urls.filter((u) => {
    const key = pageKey(u)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** 두 페이지씩 동시에 검사 (개발 서버 크롬 하나로 탭 두 개) */
const CONCURRENCY = 2

export const liveApi: ApiClient = {
  // 프로젝트 저장은 아직 서버가 없어 브라우저에 (mock 과 같음)
  createProject: mockApi.createProject,
  deleteProject: mockApi.deleteProject,
  async runInspection(project, previousVersion = 0, onProgress?: (p: InspectProgress) => void) {
    const version = previousVersion + 1
    const fixed = project.pageUrls?.length ? project.pageUrls : [project.url]
    // 명시적으로 요청한 검사에만 사용하고, store가 검사 후 찾은 페이지를 고정합니다.
    const discover = project.discover ?? 0

    // 1) 첫 페이지 — 열리지 않으면 검사 전체를 멈춰요
    const firstUrl = fixed[0]
    onProgress?.({ done: 0, total: Math.min(MAX_PAGES, fixed.length + discover), page: pathOf(firstUrl) })
    const first = await scanPage(firstUrl)
    if (first.elementCount < 5) throw new Error(BLANK_PAGE)
    // 로그인 화면으로 넘어간 페이지 (요청한 주소 → 실제로 연 주소)
    const toLogin: { from: string; to: string }[] = []
    const noteLogin = (requested: string, s: ScanResult) => {
      if (pageKey(requested) !== pageKey(s.url) && LOGIN_PATH.test(pathOf(s.url))) toLogin.push({ from: pathOf(requested), to: pathOf(s.url) })
    }
    noteLogin(firstUrl, first)

    // 2) 나머지 페이지: 입력한 페이지 + 첫 페이지 링크에서 자동으로 찾은 페이지 (중복 빼고 최대 MAX_PAGES)
    // 자동으로 찾기는 이미 넣은 페이지와 겹치지 않는 새 페이지로 discover 개를 채워요
    // (요청한 첫 주소도 넣어 둬요 — /board 가 /login 으로 넘어가면 /login 의 /board 링크를 또 검사하지 않게)
    const listed = uniqueByPath([first.url, ...fixed.slice(1)])
    const listedKeys = new Set([...listed, firstUrl].map(pageKey))
    // 주소 모양이 같은 페이지(/projects/a/inspection · /projects/b/inspection)는 화면도 같아서 하나만 골라요
    const discovered: string[] = []
    for (const l of discover ? (first.links ?? []) : []) {
      if (discovered.length >= discover) break
      if (listedKeys.has(pageKey(l)) || [...listed, ...discovered].some((u) => sameTemplate(u, l))) continue
      discovered.push(l)
    }
    const rest = uniqueByPath([...listed, ...discovered]).slice(1, MAX_PAGES)
    const total = rest.length + 1

    const scans: (ScanResult | undefined)[] = [first]
    const failed: { url: string; reason: string }[] = []
    // 실제로 연 화면 — 다른 주소가 같은 화면으로 넘어가면(예: 로그인 화면) 한 번만 결과에 넣어요
    const opened = new Set([pageKey(first.url)])
    let done = 1
    if (total > 1) onProgress?.({ done, total, page: pathOf(first.url) })
    let next = 0
    const worker = async () => {
      while (next < rest.length) {
        const idx = next++
        const url = rest[idx]
        try {
          const s = await scanPage(url)
          if (s.elementCount < 5) throw new Error('빈 화면')
          noteLogin(url, s)
          if (!opened.has(pageKey(s.url))) {
            opened.add(pageKey(s.url))
            scans[idx + 1] = s
          }
        } catch (err) {
          failed.push({ url, reason: err instanceof Error ? err.message : '검사하지 못했어요' })
        }
        done += 1
        onProgress?.({ done, total, page: pathOf(url) })
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rest.length) }, worker))

    const ok = scans.filter((s): s is ScanResult => !!s)
    // 한 화면만 남으면 예전과 똑같은 결과 (이슈 id 도 그대로)
    const inspection =
      ok.length === 1 && !failed.length ? toInspection(project.id, project.url, version, first) : mergePages(project.id, project.url, version, ok, failed)
    if (total === 1) onProgress?.({ done: 1, total: 1, page: pathOf(first.url) })
    if (!toLogin.length) return inspection
    const loginWarning =
      `${[...new Set(toLogin.map((t) => t.from))].join(' · ')} 주소가 로그인 화면(${toLogin[0].to})으로 넘어가서, 로그인 화면을 검사했어요. ` +
      `'로그인해야 보이는 화면'에서 로그인을 저장한 뒤 다시 검사해 주세요.`
    return { ...inspection, warning: [loginWarning, inspection.warning].filter(Boolean).join('\n') }
  },
}
