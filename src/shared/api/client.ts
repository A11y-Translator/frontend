// 화면이 쓰는 API 입구. 모드 스위치 하나로 검사 방식을 바꿉니다. (.env.local 의 VITE_API_MODE)
//   live (기본)          : 실제 URL 을 크롬으로 열어 axe-core 로 검사 — 개발 서버 dev/inspectProxy.ts · 배포 버전 api/scan.ts
//   http                  : 백엔드 서버 (VITE_API_BASE_URL)
//   mock                  : 임시 규칙으로 만든 결과 (shared/mocks/inspect.ts) — 오프라인 시연용
import type { CreateProjectInput, Inspection, InspectProgress, Project } from './types'
import { httpApi } from './http'
import { liveApi } from './live'
import { mockApi } from './mock'

export interface ApiClient {
  /** 새 프로젝트 만들기 */
  createProject(input: CreateProjectInput): Promise<Project>
  /**
   * 프로젝트 주소를 검사 (previousVersion 이 있으면 그다음 버전으로).
   * project.pageUrls / discover 가 있으면 여러 페이지를 검사하고, 페이지가 끝날 때마다 onProgress 를 불러요.
   */
  runInspection(project: Project, previousVersion?: number, onProgress?: (p: InspectProgress) => void): Promise<Inspection>
  /** 프로젝트 삭제 (검사 기록 포함) */
  deleteProject(projectId: string): Promise<void>
}

const requested = import.meta.env.VITE_API_MODE
/** 웹 주소(http/https)로 열린 화면인지 — 확장 프로그램 화면(chrome-extension://)에는 검사 서버가 없어서 mock */
const onWeb = typeof location !== 'undefined' && /^https?:$/.test(location.protocol)
export const API_MODE: 'live' | 'http' | 'mock' =
  requested === 'http' || requested === 'mock' || requested === 'live'
    ? requested
    : // 개발 서버는 이 컴퓨터의 크롬(dev/inspectProxy.ts), 배포 버전(Vercel)은 서버 함수(api/scan.ts)로 실제 검사
      import.meta.env.DEV || onWeb
      ? 'live'
      : 'mock'

export const api: ApiClient = API_MODE === 'http' ? httpApi : API_MODE === 'live' ? liveApi : mockApi
