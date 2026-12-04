// 지금 원정대(프로젝트)의 정보 · 팀원 · 초대 — 백엔드 A 의 /projects 를 받아 와요.
//  - http 모드: GET /projects 에서 current(서버가 보는 지금 원정대)를 찾고 → GET /projects/:id 로 팀원 · 초대
//  - 목업 모드: 스페이스 = 원정. mock.ts 의 SPACE_MEMBERS 로 팀원을 만들어요 (스페이스를 바꾸면 같이 바뀜)
// 메인보드 팀원 카드 · 프로필 이메일 · 초대하기가 여기 값을 써요.
import { useSyncExternalStore } from "react";
import { api } from "@/api";
import { isMock } from "@/api/config";
import { currentSpace } from "@/api/storage";
import { pull } from "@/api/sync";
import { ApiError } from "@/api/http";
import type {
  Invitation,
  InviteInput,
  ProjectDetail,
  ProjectMember,
  ProjectSummary,
} from "@/api/types";
import type { TeamRoleId } from "./roles";
import { getSession, hydrateSession, setServerProjects, useSession } from "./sessionStore";

interface State {
  /** 내 원정대 목록 (http 모드에서 사이드바 "현재 원정" 목록) */
  list: ProjectSummary[];
  /** 지금 원정대 상세 (팀원 · 초대) */
  detail: ProjectDetail | null;
}

let state: State = { list: [], detail: null };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function useProject(): State {
  return useSyncExternalStore(subscribe, () => state);
}
export const getProject = () => state;

/** 팀원 한 명 → 화면에서 쓰는 역할 id (기본 역할은 design · front · back, 추가한 역할은 그 id) */
export const memberRole = (m: ProjectMember): TeamRoleId | undefined => {
  const r = m.roles[0];
  return r ? (r.role ?? r.id) : undefined;
};

/** 팀원 한 명이 맡은 역할 전부 (한 사람이 여러 역할을 맡을 수 있어요) */
export const memberRoles = (m: ProjectMember): TeamRoleId[] =>
  m.roles.map((r) => r.role ?? r.id);

/** 이름으로 팀원 찾기 (프로필 이메일) */
export const findMember = (name: string) =>
  state.detail?.members.find((m) => m.name === name);

/** 지금 원정대 다시 불러오기 — http: 서버의 current 원정대 · 목업: 지금 스페이스. 앱 시작 · 로그인 · 스페이스 바꿀 때 (data/hydrate.ts) */
export function hydrateProject() {
  return pull(
    "원정대 · 팀원 불러오기",
    async () => {
      const list = await api.projects.list();
      // 목업은 지금 스페이스(직접 만든 원정 포함), 서버는 current 원정대
      const id = isMock
        ? currentSpace()
        : (list.find((p) => p.current) ?? list[0])?.id;
      return { list, detail: id ? await api.projects.get(id) : null };
    },
    (next) => {
      set(next);
      if (!isMock)
        setServerProjects(
          next.list.map((p) => ({ id: p.id, name: p.name })),
          next.detail?.id,
        );
    },
  );
}

/** http 모드 "새 원정 시작": 원정대를 만들면 서버가 그걸 지금 원정대로 봐요 → 모든 값을 새로 불러와요.
 *  마감은 시작하기에서 정하니 우선 2주 뒤로 넣어 둬요 (PUT /plan 이 고쳐요)
 *  roles = 이 원정대의 역할 (기본 3개 + 만들 때 더한 기획 · QA …) · myRoles = 만든 사람(리더)이 맡을 역할들(기본은 키, 더한 역할은 이름) — 안 보내면 서버가 리더에게 역할을 하나도 안 줘서 어느 역할 방에서도 말을 못 해요 */
export async function createServerProject(
  name: string,
  roles: { label: string; role?: "design" | "front" | "back" }[],
  myRoles: string[],
): Promise<ProjectDetail> {
  const deadline = new Date(Date.now() + 14 * 24 * 3600_000);
  deadline.setHours(18, 0, 0, 0);
  return api.projects.create({
    name,
    deadlineAt: deadline.toISOString(),
    // 역할마다 우선 1명 (인원은 시작하기에서 고쳐요)
    roles: roles.map((r) => ({ label: r.label, people: 1, ...(r.role ? { role: r.role } : {}) })),
    myRoles,
  });
}

/** 원정대 멤버 중 나 (서버 모드) */
export function myMember(detail = state.detail) {
  const me = getSession()?.user;
  if (!me || !detail) return undefined;
  return (
    detail.members.find((m) => m.userId === me.id) ??
    detail.members.find((m) => m.name === me.name)
  );
}

/** 내 역할 — 서버 모드에서는 원정대 멤버 정보에서 읽어요.
 *  로그인 정보의 user.role 은 역할이 없으면 늘 'design' 이라(백엔드 FALLBACK_ROLE) 실제와 다를 수 있어요.
 *  결과: 역할 id · null = 이 원정대에서 맡은 역할 없음 · 원정대 정보를 아직 못 불러왔으면 user.role */
export function useMyRole(): TeamRoleId | null | undefined {
  const roles = useMyRoles();
  return roles === undefined ? undefined : (roles[0] ?? null);
}

/** 내 역할 전부 — 여러 역할을 맡으면 그 방 모두에서 대화할 수 있어요.
 *  [] = 맡은 역할 없음 · undefined = 아직 모름 (로그인 전) */
export function useMyRoles(): TeamRoleId[] | undefined {
  const user = useSession()?.user;
  const { detail } = useProject();
  const fallback = user?.role ? [user.role] : undefined;
  if (isMock || !detail) return fallback;
  const m = myMember(detail);
  return m ? memberRoles(m) : fallback;
}

/** 원정대원 역할 바꾸기 (리더는 누구든 · 원정대원은 자기 것만 — 서버가 막아요). 여러 역할을 한 번에 정해요.
 *  roles = 이 원정대의 역할 id들 (기본 역할은 'design' 같은 키, 추가한 역할은 그 id). 내 역할을 바꾸면 로그인 정보의 역할도 새로 받아요 */
export async function setMemberRoles(memberId: string, roles: TeamRoleId[]) {
  const project = state.detail;
  if (!project) throw new Error("원정대 정보를 아직 못 불러왔어요");
  let updated: ProjectMember;
  try {
    updated = await api.projects.setMemberRoles(project.id, memberId, roles);
  } catch (e) {
    // 서버에 역할 바꾸기 API 가 아직 없으면(데모) 이 화면에서만 바꿔 둬요 — 새로 불러오면 서버 값으로 돌아가요
    const missing = e instanceof ApiError && (e.code === "no_such_api" || e.status === 404 || e.status === 405);
    const m = project.members.find((x) => x.id === memberId);
    if (!missing || !m) throw e;
    updated = { ...m, roles: project.roles.filter((r) => roles.includes(r.role ?? r.id)) };
  }
  if (state.detail?.id === project.id)
    set({
      detail: {
        ...state.detail,
        members: state.detail.members.map((m) => (m.id === updated.id ? updated : m)),
      },
    });
  if (!isMock && updated.userId === getSession()?.user.id) void hydrateSession();
  return updated;
}

/** 이 원정대원의 역할을 내가 바꿀 수 있나 — 리더면 누구든, 아니면 나만 */
export function canEditRole(member: ProjectMember, detail = state.detail) {
  if (!detail) return false;
  return detail.isLeader === true || member.userId === getSession()?.user.id;
}

/** 초대 링크 만들기 (리더만 — 서버가 아니면 403). 대기 중인 초대 목록에도 넣어요 */
export async function createInvitation(
  input: InviteInput,
): Promise<Invitation> {
  const project = state.detail;
  if (!project) throw new Error("원정대 정보를 아직 못 불러왔어요");
  const inv = await api.projects.invite(project.id, input);
  if (state.detail?.id === project.id)
    set({
      detail: {
        ...state.detail,
        invitations: [inv, ...(state.detail.invitations ?? [])],
      },
    });
  return inv;
}

export async function revokeInvitation(invitationId: string) {
  const project = state.detail;
  if (!project) return;
  await api.projects.revokeInvitation(project.id, invitationId);
  if (state.detail?.id === project.id)
    set({
      detail: {
        ...state.detail,
        invitations: (state.detail.invitations ?? []).filter(
          (i) => i.id !== invitationId,
        ),
      },
    });
}

/** 그 역할로 초대할 때 서버에 보낼 역할 id (숫자). 서버가 serverId 를 주면 그걸 쓰고(추가한 역할도 됨),
 *  안 주면 id 가 숫자인 역할(기본 역할)만 — 추가한 역할 id 는 'r1abc' 같은 프론트 id 라 못 골라요 */
export function inviteRoleIds(role: TeamRoleId): number[] {
  const r = state.detail?.roles.find((x) => x.role === role || x.id === role);
  const n = r ? Number(r.serverId ?? r.id) : NaN;
  return Number.isInteger(n) ? [n] : [];
}

/** 초대 링크 주소 */
export const inviteUrl = (token: string) =>
  `${window.location.origin}/invite/${encodeURIComponent(token)}`;
