// Oreum(main2) 안에 끼워졌을 때(iframe)만 쓰는 값들.
// Oreum 은 "스페이스 하나 = 프로젝트 하나"라, 끼워졌을 때는 그 프로젝트 하나만 다뤄요.
//  - ?project=<id> : 어떤 프로젝트인지 (없으면 예시 프로젝트)
//  - ?home=<url>   : "‹ 홈"을 눌렀을 때 갈 Oreum 화면 (메인보드)
// 한 번 받으면 이 탭이 닫힐 때까지 기억해요 (sessionStorage — 막혀 있으면 주소 값만 써요).
import { DEFAULT_PROJECT_ID } from '@/shared/mocks/scan'

export const isEmbedded = window.self !== window.top

function remember(key: string, fallback: string | null) {
  const fromUrl = new URLSearchParams(window.location.search).get(key)
  const storeKey = `oreum:embed-${key}`
  try {
    if (fromUrl) sessionStorage.setItem(storeKey, fromUrl)
    return fromUrl ?? sessionStorage.getItem(storeKey) ?? fallback
  } catch {
    return fromUrl ?? fallback
  }
}

export const embedProjectId = () => remember('project', DEFAULT_PROJECT_ID) ?? DEFAULT_PROJECT_ID

/** Oreum 메인보드 주소 — http(s) 주소만 받아요 */
export function embedHomeUrl() {
  const url = remember('home', null)
  return url && /^https?:\/\//.test(url) ? url : null
}

/** "‹ 이전 화면" 버튼 글자 — Oreum 이 넘겨준 화면 이름 (예: '프론트' · '요청 상세'). 없으면 메인보드 */
export function embedHomeLabel() {
  return (remember('homeLabel', null) ?? '메인보드').slice(0, 40)
}

/** Oreum(바깥 창)에 알리기 — 검사 결과 프로젝트 id · 실패 · "주소 바꾸기" 요청. 받는 쪽은 보낸 곳(origin)을 확인해요 */
export type OreumMessage =
  | { type: 'oreum:a11y-project'; projectId?: string; url: string }
  | { type: 'oreum:a11y-error'; message: string }
  | { type: 'oreum:a11y-change-url' }
  /** "‹ 이전 화면" — Oreum 이 새로고침 없이 바로 전 화면으로 옮겨요 */
  | { type: 'oreum:a11y-back' }
  /** 검사 결과에서 화면을 뺐어요 — Oreum 의 "페이지 직접 추가" 목록에서도 빼요 (page = '/rooms/all' 같은 경로) */
  | { type: 'oreum:a11y-page-removed'; page: string }
export function notifyOreum(message: OreumMessage) {
  if (!isEmbedded) return
  const home = embedHomeUrl()
  window.parent.postMessage(message, home ? new URL(home).origin : '*')
}

// 첫 주소의 값을 기억해 둠
if (isEmbedded) {
  embedProjectId()
  embedHomeUrl()
}
