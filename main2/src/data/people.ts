// 사람 정보 (프로필 창): 이메일 · GitHub 아이디
//  - 이메일: 원정대 멤버(서버 /projects/:id) → 목업이면 예시 값
//  - GitHub: 백엔드에 칸이 없어요 → 내 것만 이 브라우저에 저장해서 보여 줘요(선택). 서버 모드에선 다른 팀원 GitHub 은 안 보여요
//  - 서버 모드에서는 예시 사람(PEOPLE · SPACE_MEMBERS)을 섞지 않아요 — 같은 이름의 실제 팀원에게 예시 값이 붙지 않게
//  - GitHub 아이디가 없는 사람은 프로필에 GitHub 줄이 안 보여요
import { useSyncExternalStore } from "react";
import { isMock } from "@/api/config";
import { readJSON, removeKey, writeJSON } from "@/api/storage";
import { SPACE_MEMBERS } from "./mock";
import { findMember, getProject, useProject } from "./projectStore";
import type { TeamRoleId } from "./roles";
import { getSession } from "./sessionStore";
import { getMyProfile, useMyProfile } from "./myProfile";

export interface PersonInfo {
  email?: string;
  github?: string;
}

/** 예시 팀원 (mock.ts 의 SPACE_MEMBERS 와 같은 이름) */
const PEOPLE: Record<string, PersonInfo> = {
  김혜승: { email: "hyeseung@example.com" },
  박서연: { email: "seoyeon.park@example.com" },
  이민준: { email: "minjun.lee@example.com", github: "minjun-dev" },
  최지우: { email: "jiwoo.choi@example.com", github: "jiwoo-choi" },
  정하윤: { email: "hayoon.jung@example.com", github: "hayoon-api" },
  한도윤: { email: "doyoon.han@example.com" },
};

/* ───────── 내 GitHub (선택) ───────── */

const MY_GITHUB_KEY = "oreum:my-github:v1";
let myGithub = (() => {
  const v = readJSON(MY_GITHUB_KEY);
  return typeof v === "string" ? v : "";
})();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** 'https://github.com/abc' · '@abc' · 'abc' → 'abc' */
export function githubId(text: string) {
  return text
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#\s]/)[0];
}

export const githubUrl = (id: string) =>
  `https://github.com/${encodeURIComponent(id)}`;

export function setMyGithub(text: string) {
  myGithub = githubId(text);
  if (myGithub) writeJSON(MY_GITHUB_KEY, myGithub);
  else removeKey(MY_GITHUB_KEY);
  listeners.forEach((l) => l());
}

export function useMyGithub() {
  return useSyncExternalStore(subscribe, () => myGithub);
}

/** 사람 한 명의 정보. 나라면 로그인한 이메일 · 내가 넣은 GitHub */
export function personInfo(name: string): PersonInfo {
  const me = getSession()?.user;
  if (me && me.name === name)
    return {
      email: getMyProfile().email || me.email || (isMock ? PEOPLE[name]?.email : undefined),
      github: myGithub || undefined,
    };
  const email = findMember(name)?.email;
  if (!isMock) return email ? { email } : {};
  // 목업: 원정대 팀원 정보의 이메일이 먼저, 없으면 예시 값
  return {
    ...PEOPLE[name],
    ...(email || PEOPLE[name]?.email
      ? { email: email || PEOPLE[name]?.email }
      : {}),
  };
}

/** 화면에서: 내 GitHub 을 바꾸면 다시 그려져요 */
export function usePersonInfo(name: string): PersonInfo {
  useMyGithub();
  useMyProfile();
  useProject();
  return personInfo(name);
}

/* ───────── 역할 찾기 (메시지 화면 · 전체 할 일) ───────── */

/** 이름 → 역할: 원정 멤버 목록에서 먼저, 없으면 카드에서 (그래도 없으면 undefined) */
export function roleOf(
  name: string,
  cards: readonly {
    maker: string;
    requester: string;
    fromRole: TeamRoleId;
    toRole: TeamRoleId;
  }[] = [],
): TeamRoleId | undefined {
  const member = findMember(name);
  const r = member?.roles[0];
  if (r) return r.role ?? r.id;
  if (isMock)
    for (const list of Object.values(SPACE_MEMBERS)) {
      const hit = list.find((p) => p.name === name);
      if (hit) return hit.role;
    }
  const c = cards.find((x) => x.maker === name || x.requester === name);
  return c ? (c.maker === name ? c.fromRole : c.toRole) : undefined;
}

/** 메시지를 보낼 수 있는 사람들: 모든 원정의 멤버 + 카드에 나오는 사람 (나 빼고) */
export function knownPeople(
  me: string,
  cards: readonly { maker: string; requester: string }[] = [],
) {
  const names = new Set<string>();
  if (isMock)
    for (const list of Object.values(SPACE_MEMBERS))
      list.forEach((p) => names.add(p.name));
  getProject().detail?.members.forEach((m) => names.add(m.name));
  cards.forEach((c) => {
    names.add(c.maker);
    names.add(c.requester);
  });
  names.delete(me);
  return [...names].sort((a, b) => a.localeCompare(b, "ko"));
}
