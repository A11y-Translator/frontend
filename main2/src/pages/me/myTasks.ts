// 참여한 모든 원정에서 "내 일" 모으기 — 전체 할 일 화면 · 내 메뉴 숫자에서 같이 써요
//  - 목업: 지금 원정은 화면 값, 다른 원정은 이 브라우저에 저장된 값
//  - 서버: 백엔드가 "지금 원정"의 카드만 줘요(GET /requests). 다른 원정 API 가 없어서
//    이번 접속 동안 서버에서 받아 본 원정의 카드를 sessionStorage 에 모아 두고 "이번 접속에서 본 값"으로 보여 줘요
//    (탭을 닫으면 사라지는 임시 값 — 백엔드에 /me/tasks 가 생기면 그걸로 바꾸면 돼요)
import { useEffect } from "react";
import { isMock } from "@/api/config";
import { ME } from "@/data/mock";
import { useProject } from "@/data/projectStore";
import {
  isMyWork,
  isOpen,
  readRequestsOf,
  useRequests,
  type HandoffCard,
} from "@/data/requestStore";
import { useSession, useWorkspace, type Workspace } from "@/data/sessionStore";

export interface MyTaskGroup {
  space: Workspace;
  cards: HandoffCard[];
  /** 서버 모드에서 지금 원정이 아닌 것 — 이번 접속에서 본 값 (열어 볼 수는 없음) */
  stale?: boolean;
}

const SEEN_KEY = "oreum:seen-cards:";
function readSeen(space: string): HandoffCard[] {
  try {
    const v = JSON.parse(
      sessionStorage.getItem(SEEN_KEY + space) ?? "[]",
    ) as unknown;
    return Array.isArray(v) ? (v as HandoffCard[]) : [];
  } catch {
    return [];
  }
}

/** 원정마다 내 일 (내 일이 없는 원정은 빼요). 지금 원정은 화면 값, 다른 원정은 저장된 값 */
export function useMyTaskGroups(): {
  me: string;
  current: Workspace;
  groups: MyTaskGroup[];
} {
  const me = useSession()?.user.name ?? ME.name;
  const { current, list } = useWorkspace();
  const live = useRequests();
  const loadedId = useProject().detail?.id;

  // 서버 모드: 지금 원정의 카드를 이번 접속 동안 기억 (원정 정보와 카드가 같은 원정일 때만)
  useEffect(() => {
    if (isMock || loadedId !== current.id) return;
    try {
      sessionStorage.setItem(SEEN_KEY + current.id, JSON.stringify(live));
    } catch {
      /* 저장 못 해도 지금 원정은 보여요 */
    }
  }, [live, current.id, loadedId]);

  const groups = list
    .map((w) => {
      const now = w.id === current.id;
      const cards = now ? live : isMock ? readRequestsOf(w.id) : readSeen(w.id);
      return {
        space: w,
        cards: cards.filter((c) => isMyWork(c, me)),
        stale: !isMock && !now,
      };
    })
    .filter((g) => g.cards.length > 0);
  return { me, current, groups };
}

/** 안 끝난 내 일 수 (모든 원정) */
export function useMyOpenTaskCount() {
  return useMyTaskGroups().groups.reduce(
    (n, g) => n + g.cards.filter(isOpen).length,
    0,
  );
}
