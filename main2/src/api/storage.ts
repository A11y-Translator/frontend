// 브라우저 저장소(localStorage) 읽기 · 쓰기. 목업 모드의 "서버" 역할을 합니다.

export function readJSON(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? null : (JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 저장소를 못 쓰면 이번 방문 동안만 기억 */
  }
}

export function removeKey(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* 저장소를 못 쓰면 그대로 둠 */
  }
}

/* ───────── 스페이스(= 프로젝트)마다 따로 저장 ─────────
 * Oreum 은 "스페이스 하나 = 프로젝트 하나"라, 일정 · 넘겨주기 카드 · 방 대화 · 알림 읽음 · 접근성 검사는 스페이스마다 따로 둬요.
 * 기본 스페이스(a11y-team)는 예전 키 그대로라 이미 저장한 데이터가 그대로 보여요. 다른 스페이스는 "키@스페이스id".
 * (서버가 붙으면 서버가 스페이스별로 나눠 줘요) */
const SPACE_KEY = 'oreum:workspace:v1'
/** data/mock.ts 의 WORKSPACES[0].id 와 같아야 해요 */
const DEFAULT_SPACE = 'a11y-team'

export function currentSpace(): string {
  const v = readJSON(SPACE_KEY)
  return typeof v === 'string' && v ? v : DEFAULT_SPACE
}

/** 지금 스페이스의 저장 키 */
export function spaceKey(key: string): string {
  const space = currentSpace()
  return space === DEFAULT_SPACE ? key : `${key}@${space}`
}

const spaceListeners = new Set<() => void>()
/** 스페이스를 바꾸면 불러요 — 각 저장소가 새 스페이스 값을 다시 읽어요 */
export function onSpaceChange(listener: () => void) {
  spaceListeners.add(listener)
  return () => {
    spaceListeners.delete(listener)
  }
}
export function notifySpaceChange() {
  spaceListeners.forEach((l) => l())
}
