// 메인보드를 "지금 스페이스(= 프로젝트)" 데이터로 채우는 계산들.
//  - 방 카드: AI 요약 · 최근 자료 · 마지막 메시지를 그 스페이스의 넘겨주기 카드와 방 대화에서 만들어요
//  - 팀원: 원정대 팀원(projectStore) + 카드에 나오는 사람 → 사람마다 맡은 일 · 확인할 일 · 막힘
// 스페이스를 바꾸면 각 저장소가 새 값을 읽으니, 여기 결과도 그대로 바뀌어요.
import {
  blockedDays,
  dueShort,
  dueState,
  isOpen,
  parseWhen,
  sortByUrgency,
  statusText,
  urgency,
  type HandoffCard,
} from "@/data/requestStore";
import type { RoomMessage } from "@/data/roomStore";
import { ROOM_CARDS, type RoomCardData } from "./boardData";
import { roleInfo, type TeamRoleId } from "@/data/roles";
import { isMock } from "@/api/config";
import { demoOn, shiftDeep } from "@/data/demoData";

/** 피그마 예시 글자를 빈칸 채우기로 쓰는 스페이스 (목업 모드에서만 — 서버 모드는 실제 값만 보여요) */
const FIGMA_SPACE = "a11y-team";

const ROLE_ORDER: TeamRoleId[] = ["design", "front", "back"];
/** 기본 역할 먼저, 추가한 역할은 뒤에 */
const order = (r: TeamRoleId) =>
  ROLE_ORDER.includes(r) ? ROLE_ORDER.indexOf(r) : ROLE_ORDER.length;

/* ───────── 방 카드 ───────── */

export interface LiveRoomCard {
  role: TeamRoleId;
  newMessages: number;
  aiSummary: string;
  latestLink: { kind: string; title: string } | null;
  lastMessage: { title: string; when: string; lines: string[] } | null;
}

/** '방금' · '12분 전' · '3시간 전' · '11/20' */
function ago(ts: number, now = Date.now()) {
  const min = Math.floor((now - ts) / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 이 역할이 만드는(보내는) 카드로 한 줄 요약: 막힘 → 오늘 마감 → 전달 완료 → 진행 중 → 받은 요청 */
function summarize(role: TeamRoleId, cards: readonly HandoffCard[]) {
  const mine = cards.filter((c) => c.fromRole === role);
  const phrase = (c: HandoffCard): [number, string] | null => {
    if (!isOpen(c)) return null;
    if (c.blocked) return [0, `${c.title} ${blockedDays(c)}일째 막힘`];
    const due = dueState(c);
    if (due === "overdue") return [1, `${c.title} 마감 지남`];
    if (due === "today" && c.status !== "delivered")
      return [2, `${c.title} 오늘 마감 예정`];
    if (c.status === "delivered")
      return [3, `${c.title} 전달 완료 · 확인 대기`];
    if (c.status === "accepted") return [4, `${c.title} 진행 중`];
    return [5, `${c.title} 요청 받음`];
  };
  const lines = mine
    .map(phrase)
    .filter((x): x is [number, string] => x !== null)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 2)
    .map((x) => x[1]);
  if (lines.length > 0) return lines.join(" · ");
  return mine.length > 0
    ? "주고받은 일을 모두 확인까지 끝냈어요"
    : "아직 주고받는 일이 없어요";
}

/** 'Figma  로그인 화면 v2' → { kind: 'Figma', title: '로그인 화면 v2' } (넘겨주기 카드 링크 글자 모양) */
function linkOf(text: string) {
  const [kind, ...rest] = text.split(/\s{2,}/);
  return rest.length > 0
    ? { kind, title: rest.join(" ") }
    : { kind: "링크", title: text };
}

export function liveRoomCard(
  role: TeamRoleId,
  space: string,
  cards: readonly HandoffCard[],
  messages: readonly RoomMessage[],
): LiveRoomCard {
  const seed: RoomCardData | undefined =
    isMock && space === FIGMA_SPACE
      ? ROOM_CARDS.find((c) => c.role === role)
      : !isMock && demoOn()
        ? shiftDeep(ROOM_CARDS.find((c) => c.role === role))
        : undefined;
  // 최근 자료: 이 역할이 보낸 카드 중 링크가 있는 가장 최근 것 (목록 뒤쪽이 최근)
  const withLink = [...cards]
    .reverse()
    .find((c) => c.fromRole === role && c.links.length > 0);
  // 마지막 메시지: 이 방에 쓴 가장 최근 메시지
  const last = [...messages]
    .filter((m) => m.room === role)
    .sort((a, b) => b.ts - a.ts)[0];
  return {
    role,
    newMessages: seed?.newMessages ?? 0,
    aiSummary: summarize(role, cards),
    latestLink: withLink
      ? linkOf(withLink.links[0])
      : (seed?.latestLink ?? null),
    lastMessage: last
      ? { title: last.author, when: ago(last.ts), lines: [last.text] }
      : (seed?.lastMessage ?? null),
  };
}

/* ───────── 팀원 ───────── */

export type MemberState = "blocked" | "confirm" | "doing" | "free";

export interface MemberStatus {
  name: string;
  role: TeamRoleId;
  me: boolean;
  /** 내가 만들어 보낼 일 (아직 전달 전) */
  doing: HandoffCard[];
  /** 받은 결과물 — 내가 확인해야 끝나요 */
  toConfirm: HandoffCard[];
  blocked: HandoffCard[];
  state: MemberState;
  /** 눌렀을 때 갈 곳: 막힌 카드 → 확인할 카드 → 그 사람의 방 */
  path: string;
}

/** members = 원정대 팀원 (projectStore: 서버의 /projects/:id · 목업은 mock.ts 의 SPACE_MEMBERS) */
export function memberStatuses(
  members: readonly { name: string; role: TeamRoleId }[],
  cards: readonly HandoffCard[],
  me: { name: string; role: TeamRoleId } | null,
): MemberStatus[] {
  const people = new Map<string, TeamRoleId>();
  for (const p of members) people.set(p.name, p.role);
  if (me && !people.has(me.name)) people.set(me.name, me.role);
  for (const c of cards) {
    if (!people.has(c.maker)) people.set(c.maker, c.fromRole);
    if (!people.has(c.requester)) people.set(c.requester, c.toRole);
  }
  return [...people.entries()]
    .map(([name, role]) => {
      const open = cards.filter(isOpen);
      const doing = open.filter(
        (c) => c.maker === name && c.status !== "delivered",
      );
      const toConfirm = open.filter(
        (c) => c.requester === name && c.status === "delivered",
      );
      const blocked = doing.filter((c) => c.blocked);
      const state: MemberState = blocked.length
        ? "blocked"
        : toConfirm.length
          ? "confirm"
          : doing.length
            ? "doing"
            : "free";
      const first = blocked[0] ?? toConfirm[0];
      return {
        name,
        role,
        me: name === me?.name,
        doing,
        toConfirm,
        blocked,
        state,
        path: first ? `/requests/${first.id}` : roleInfo(role).path,
      };
    })
    .sort(
      (a, b) =>
        Number(b.me) - Number(a.me) ||
        order(a.role) - order(b.role) ||
        a.name.localeCompare(b.name, "ko"),
    );
}

/* ───────── 상태별 거르기 (원정대 흐름 범례 · 내 일 · 전체 할 일) ───────── */

/** 마지막으로 손댄 때(ms) — 기록의 ts, 없으면 '11/18 09:40' 글자에서 */
export function updatedAt(c: HandoffCard) {
  const last = c.history[c.history.length - 1];
  if (!last) return 0;
  return last.ts ?? parseWhen(last.at)?.date.getTime() ?? 0;
}
export const byRecent = (a: HandoffCard, b: HandoffCard) =>
  updatedAt(b) - updatedAt(a);

/** 핀을 눌렀을 때 갈 곳: 그 구간의 막힌 일 → 급한 일 → 최근에 끝낸 일. 일이 없으면 루트 상세 */
export function checkpointHref(no: number, cards: readonly HandoffCard[]) {
  const mine = cards.filter((c) => c.checkpoint === no);
  const pick = sortByUrgency(mine)[0] ?? [...mine].sort(byRecent)[0];
  return pick ? `/requests/${pick.id}` : "/route";
}

export type LegendFilter = "progress" | "done" | "blocked";
/** 범례로 고른 상태의 일: 진행 중 = 급한 순 → 최근 순 · 완료 = 최근 순 · 막힘 = 급한 순(오래 막힌 것부터) */
export function legendCards(f: LegendFilter, cards: readonly HandoffCard[]) {
  if (f === "blocked") return sortByUrgency(cards.filter((c) => c.blocked));
  if (f === "done") return cards.filter((c) => !isOpen(c)).sort(byRecent);
  return cards
    .filter((c) => isOpen(c) && !c.blocked)
    .sort((a, b) => urgency(a) - urgency(b) || byRecent(a, b));
}

/** 상태 이름 (범례 · 거르기 칩) */
export const LEGEND_TEXT: Record<LegendFilter, string> = {
  progress: "진행 중",
  done: "완료",
  blocked: "막힘",
};

/** 일 한 줄의 점 색 · 오른쪽 글자: 완료 → 막힘 → 마감 임박 → 그 밖 상태 */
export function cardTone(r: HandoffCard): {
  tone: "done" | "blocked" | "due" | "progress";
  right: string;
} {
  if (!isOpen(r)) return { tone: "done", right: statusText(r) };
  if (r.blocked)
    return { tone: "blocked", right: `${blockedDays(r)}일째 막힘` };
  const due = dueState(r);
  if (due === "today")
    return {
      tone: "due",
      right: `오늘 ${dueShort(r.due).replace(/^오늘\s*/, "")}`,
    };
  if (due === "overdue") return { tone: "due", right: statusText(r) };
  return { tone: "progress", right: statusText(r) };
}
export const TONE_DOT = {
  done: "bg-summit",
  blocked: "bg-danger",
  due: "bg-due",
  progress: "bg-primary",
} as const;
export const TONE_TEXT = {
  done: "text-muted",
  blocked: "text-danger",
  due: "text-due",
  progress: "text-muted",
} as const;

/* ───────── 체크포인트 상태 (메인보드 원정대 흐름 · 원정 진행 3D) ───────── */

export type StepKind = "blocked" | "progress" | "done" | "later";

/** 체크포인트 상태: 그 구간 카드 중 막힌 게 있으면 막힘 → 안 끝난 게 있으면 진행 중 → 다 끝났으면 완료 → 아직이면 예정 */
export function stepKind(no: number, cards: readonly HandoffCard[]): StepKind {
  const mine = cards.filter((c) => c.checkpoint === no);
  const open = mine.filter(isOpen);
  if (open.some((c) => c.blocked)) return "blocked";
  if (open.length > 0) return "progress";
  if (mine.length > 0) return "done";
  return "later";
}

export const STEP_TEXT: Record<StepKind, string> = {
  blocked: "막힘",
  progress: "진행 중",
  done: "완료",
  later: "예정",
};
// Figma Route / Pin 설명: Head fill — 완료 summit / 막힘 blocked / 지금 text-on-dark / 예정 checkpoint
export const PIN_HEAD: Record<StepKind, string> = {
  done: "bg-summit text-ink",
  blocked: "bg-blocked text-white",
  progress: "border border-summit/20 bg-primary text-summit",
  later: "bg-checkpoint text-ink",
};

/** 원정 진행도 — 산길 위 어디까지 왔는지 (지점 번호 단위: 0 출발 · 1…N 체크포인트 · N+1 정상)
 *  - 앞에서부터 완료된 체크포인트까지는 다 칠하고
 *  - 그다음 진행 중인 체크포인트는 그 구간 일 중 끝낸 비율만큼만 (조금이라도 보이게 최소 0.15)
 *  - 모두 완료면 정상까지 */
export function routeProgress(count: number, cards: readonly HandoffCard[]) {
  let done = 0;
  while (done < count && stepKind(done + 1, cards) === "done") done++;
  if (done === count) return count + 1;
  const next = cards.filter((c) => c.checkpoint === done + 1);
  if (next.length === 0) return done;
  const closed = next.filter((c) => !isOpen(c)).length;
  return done + Math.max(0.15, closed / next.length);
}
