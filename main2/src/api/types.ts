// API 가 주고받는 값의 모양(DTO). 화면과 저장소가 쓰는 타입을 그대로 내보내서, 서버 응답도 같은 모양이면 바로 붙습니다.
// (저장소 타입을 다시 적지 않고 가져다 씀 — 한 곳만 고치면 돼요)
import type { PlanCheckpoint, PlanRole } from '@/data/planStore'
import type { HandoffCard, RequestAction } from '@/data/requestStore'

export type { RoleId } from '@/data/mock'
/** 로그인한 사용자 · 세션 · 팀 스페이스 */
export type { Session, User, Workspace } from '@/data/sessionStore'
/** 시작하기에서 정한 일정 (마감일 · 역할 · 체크포인트) */
export type { Plan, PlanCheckpoint, PlanRole } from '@/data/planStore'
/** 넘겨주기 카드 + 주고받은 기록 */
export type { HandoffCard, HistoryKind, HistoryRecord, NewRequest, RequestAction, RequestStatus } from '@/data/requestStore'
/** 방 대화 메시지 */
export type { RoomId, RoomMessage } from '@/data/roomStore'
/** 메시지 첨부 (Figma 미리보기 · PR 카드 · 링크 칩 · 넘겨주기 배지) */
export type { Attachment } from '@/pages/rooms/roomData'
/** 알림 */
export type { Notification } from '@/data/notificationStore'

/** 체크포인트(구간) = 프로젝트의 단계. Plan.checkpoints 의 한 칸 */
export type Checkpoint = PlanCheckpoint

/* ───────── 로그인 ───────── */

export interface LoginInput {
  email: string
  password: string
}

/** 구글 로그인: 구글이 준 ID 토큰(credential). 목업에서는 비어 있음 */
export interface GoogleLoginInput {
  credential?: string
}

/* ───────── 기획안 · 추천 루트 ───────── */

/** 올린 기획안 파일 정보 */
export interface PlanFile {
  id: string
  name: string
  /** 바이트 */
  size: number
  /** MIME (application/pdf …) */
  type: string
  /** 쪽수 (모르면 null) */
  pages: number | null
  /** 서버에 올라간 파일 주소 (있으면) */
  url?: string
}

/** 기획안을 넣은 방법: 파일(올린 뒤 fileId) · 링크 · 직접 입력 */
export type PlanSource = { type: 'file'; name: string; fileId?: string } | { type: 'link'; url: string } | { type: 'text'; text: string }

/** AI 추천 루트 만들기에 보내는 값 */
export interface RouteRecommendInput {
  deadline: { date: string; time: string; unit: 'day' | 'hour' }
  roles: PlanRole[]
  source: PlanSource
}

/** AI 추천 루트: 산 위 체크포인트 (베이스 캠프 · 정상 제외, 최대 8개) */
export interface RouteRecommendation {
  checkpoints: PlanCheckpoint[]
}

/* ───────── 넘겨주기 카드 ───────── */

/** PATCH /requests/:id — 한 일(action)과 그 결과로 프론트가 계산한 카드(card)를 함께 보냄 */
export interface RequestUpdate {
  action: RequestAction
  card: HandoffCard
}

/* ───────── 알림 ───────── */

export interface MarkReadInput {
  ids: string[]
}

/** 오류 응답 본문: { "message": "보여 줄 문구", "code": "선택" } */
export interface ApiErrorBody {
  message: string
  code?: string
}

/* ───────── 회원 가입 ───────── */

export interface RegisterInput {
  email: string
  password: string
  name: string
}

/* ───────── 원정대 · 팀원 · 초대 (백엔드 A: /projects · /invitations) ───────── */

/** 원정대의 역할. id = 기본 역할은 서버 id(글자), 시작하기에서 추가한 역할은 프론트가 만든 id('r1abc') */
export interface ProjectRole {
  id: string
  label: string
  people: number
  /** 기본 역할이면 design · front · back */
  role?: 'design' | 'front' | 'back'
  /** 서버의 역할 번호 (초대 roleIds 에 넣는 값). 직접 추가한 역할은 id 가 프론트 id('r1abc')라 이걸로 초대해요 */
  serverId?: number
}

export interface ProjectMember {
  id: string
  userId: string
  name: string
  email: string
  isLeader: boolean
  roles: ProjectRole[]
  joinedAt: string | null
}

export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired'

export interface Invitation {
  id: string
  token: string
  email: string | null
  status: InvitationStatus
  roles: ProjectRole[]
  invitedBy: { id: string; name: string }
  expiresAt: string | null
  createdAt: string | null
}

/** GET /projects 한 줄 */
export interface ProjectSummary {
  id: string
  workspaceId: string
  name: string
  deadlineAt: string | null
  scheduleUnit: 'day' | 'hour'
  status: string
  roles: ProjectRole[]
  isLeader?: boolean
  /** 내가 맡은 역할의 서버 id */
  myRoles?: string[]
  /** 서버가 "지금 원정대"로 보는 것 (가장 최근에 들어간 원정대) */
  current?: boolean
}

/** GET /projects/:id — 팀원 전체 + (리더에게만) 대기 중인 초대 */
export interface ProjectDetail extends ProjectSummary {
  members: ProjectMember[]
  invitations?: Invitation[]
}

/** POST /projects */
export interface CreateProjectInput {
  name: string
  /** ISO 날짜시각 */
  deadlineAt: string
  scheduleUnit?: 'day' | 'hour'
  workspaceId?: number
  roles?: { label: string; people: number; role?: 'design' | 'front' | 'back' }[]
  myRoles?: string[]
}

/** POST /projects/:id/invitations — email 이 없으면 링크 초대 */
export interface InviteInput {
  email?: string
  roleIds?: number[]
}

/** GET /invitations/:token — 로그인 전에도 볼 수 있는 초대 미리보기 */
export interface InvitationPreview {
  project: { id: string; name: string }
  invitedBy: { name: string }
  email: string | null
  status: InvitationStatus
  roles: ProjectRole[]
  expiresAt: string | null
}

/** POST /invitations/:token/accept */
export interface AcceptInvitationResult {
  project: ProjectSummary
  member: ProjectMember
}
