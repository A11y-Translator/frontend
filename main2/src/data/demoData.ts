// 서버 모드의 "예시 데이터" — 피그마에 그려진 예시 업무(넘겨주기 카드) · 방 대화 · 방 카드를 서버 값 위에 겹쳐 보여 줘요 (데모용)
//  - 데모 계정 하나에만 보여요. 다른 계정은 프로젝트를 처음부터 만들어 써요
//    (이메일을 코드에 그대로 두지 않으려고 이메일의 해시(FNV-1a)로 비교해요)
//  - DB 에는 넣지 않아요: 서버 API 로 넣으면 만든 사람 · 보낸 사람이 전부 넣은 사람 이름이 돼서 예시가 깨져요
//  - 예시 날짜(오늘 = 11/18)는 진짜 오늘 기준으로 옮겨요 → 마감 · 지연이 지금도 말이 돼요
//  - 예시 카드에 한 일(수락 · 전달 …)은 이 브라우저에만 저장돼요
//  - 목업 모드는 원래대로(예시 스페이스에만)
import { useSyncExternalStore } from "react";
import { isMock } from "@/api/config";
import { getSession, subscribeSession } from "./sessionStore";

const DEMO_ACCOUNTS = new Set(["57690550"]);

function fnv(text: string) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

/** 서버 모드에서 예시 데이터를 보여 주는지 — 데모 계정으로 로그인했을 때만 (목업 모드는 늘 false — 목업은 원래 예시를 따로 보여 줘요) */
export function demoOn() {
  const email = getSession()?.user.email;
  return !isMock && !!email && DEMO_ACCOUNTS.has(fnv(email.trim().toLowerCase()));
}
export const useDemoOn = () => useSyncExternalStore(subscribeSession, demoOn);
/** 로그인 · 로그아웃으로 바뀔 때 */
export const subscribeDemo = subscribeSession;

/* ───────── 날짜 옮기기 ───────── */

const DAY = 24 * 3600_000;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 예시의 "오늘"(11/18)에서 진짜 오늘까지 며칠 */
function offsetDays(today = new Date()) {
  const demo = new Date(today.getFullYear(), 10, 18);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((t.getTime() - demo.getTime()) / DAY);
}

/** '11/17 18:00' · '11/22 (토)' → 오늘 기준으로 옮긴 날짜 (요일도 다시) */
export function shiftText(text: string, days = offsetDays()): string {
  if (!days) return text;
  const year = new Date().getFullYear();
  return text.replace(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])(\s*\(([일월화수목금토])\))?/g, (all, m: string, d: string, wk?: string) => {
    const month = Number(m);
    const day = Number(d);
    if (month < 1 || month > 12 || day < 1 || day > 31) return all;
    const date = new Date(year, month - 1, day + days);
    const md = `${date.getMonth() + 1}/${date.getDate()}`;
    return wk ? `${md}${wk.replace(/\(.\)/, `(${WEEK[date.getDay()]})`)}` : md;
  });
}

/** 값 안의 글자를 모두 날짜 옮기기 (카드 · 방 대화 · 방 카드에 그대로 씀) */
export function shiftDeep<T>(value: T, days = offsetDays()): T {
  if (!days) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return shiftText(v, days);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "id" || k === "href" || k === "path" ? x : walk(x)]));
    return v;
  };
  return walk(value) as T;
}
