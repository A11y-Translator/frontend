// 내 메뉴 "전체 할 일" — 참여한 모든 원정에서 내가 맡은 일 (내가 만들 일 + 내가 확인할 일)
//  - 위: 진행 중 · 막힘 · 완료 거르기 (하나만 · 다시 누르면 전체)
//  - 원정마다 묶어서, 급한 순 → 최근 순. 누르면 그 원정으로 바꾸고 그 일 화면으로
// 지금 원정의 카드는 화면에 있는 값, 다른 원정은 저장된 값 (서버 모드는 이번 접속에서 본 값 — ./myTasks)
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  isOpen,
  routeText,
  sortByUrgency,
  type HandoffCard,
} from "@/data/requestStore";
import { isMock } from "@/api/config";
import { selectWorkspace } from "@/data/sessionStore";
import { useToast } from "@/ui/toast";
import { useMyTaskGroups } from "./myTasks";
import { Page } from "@/layout/Page";
import { PageHeader } from "@/ui";
import {
  byRecent,
  cardTone,
  legendCards,
  LEGEND_TEXT,
  TONE_DOT,
  TONE_TEXT,
  type LegendFilter,
} from "../board/boardLive";

const FILTERS: LegendFilter[] = ["progress", "blocked", "done"];

/** 거르기 없음: 안 끝난 일(급한 순) 다음에 끝낸 일(최근 순) */
const ordered = (cards: HandoffCard[], f: LegendFilter | null) =>
  f
    ? legendCards(f, cards)
    : [
        ...sortByUrgency(cards),
        ...cards.filter((c) => !isOpen(c)).sort(byRecent),
      ];

export function MyTasksPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<LegendFilter | null>(null);
  const mine = useMyTaskGroups();
  const { me, current } = mine;
  const groups = mine.groups.map((g) => ({
    space: g.space,
    stale: g.stale,
    all: g.cards,
    shown: ordered(g.cards, filter),
  }));
  const count = (f: LegendFilter) =>
    groups.reduce((n, g) => n + legendCards(f, g.all).length, 0);
  const toast = useToast();
  const open = (space: string, id: string) => {
    if (space !== current.id && !selectWorkspace(space)) {
      toast(
        "서버에서는 아직 원정을 바꿀 수 없어요 · 이번 접속에서 본 내용만 보여요",
      );
      return;
    }
    navigate(`/requests/${id}`);
  };

  return (
    <Page>
      <PageHeader
        title="전체 할 일"
        sub={
          isMock
            ? "참여한 모든 원정에서 내가 만들 일과 내가 확인할 일이에요."
            : "지금 원정의 내 일이에요. 다른 원정은 이번 접속에서 열어 본 것만 (임시로) 보여요."
        }
      />

      <div
        role="group"
        aria-label="상태로 거르기"
        className="mt-5 flex flex-wrap gap-1.5"
      >
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter((cur) => (cur === f ? null : f))}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${filter === f ? "bg-ink text-canvas" : "border border-line bg-surface text-ink hover:bg-fill-2"}`}
          >
            {LEGEND_TEXT[f]} <span className="font-mono">{count(f)}</span>
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          아직 맡은 일이 없어요. 원정에서 요청을 받으면 여기에 모여요.
        </p>
      ) : (
        <div className="mt-5 flex flex-col gap-5">
          {groups.map((g) => (
            <section
              key={g.space.id}
              aria-labelledby={`tasks-${g.space.id}`}
              className="rounded-3xl border border-line bg-surface px-5 py-4"
            >
              <h2
                id={`tasks-${g.space.id}`}
                className="flex items-center gap-2 text-[15px] font-bold text-ink"
              >
                {g.space.name}
                {g.space.id === current.id && (
                  <span className="rounded-md bg-fill-2 px-1.5 text-[11px] font-medium text-muted">
                    지금 원정
                  </span>
                )}
                {g.stale && (
                  <span className="rounded-md bg-fill-2 px-1.5 text-[11px] font-medium text-muted">
                    이번 접속에서 본 값
                  </span>
                )}
                <span className="font-mono text-xs font-medium text-muted">
                  {g.shown.length}
                </span>
              </h2>
              {g.shown.length === 0 ? (
                <p className="mt-2 text-xs text-muted">
                  {filter ? `${LEGEND_TEXT[filter]}인 일이 없어요.` : ""}
                </p>
              ) : (
                <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
                  {g.shown.map((r) => {
                    const { tone, right } = cardTone(r);
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => open(g.space.id, r.id)}
                          className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-3 text-left hover:bg-fill-2"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden
                              className={`size-2 shrink-0 rounded-full ${TONE_DOT[tone]}`}
                            />
                            <span className="truncate text-sm font-semibold text-ink">
                              {r.title}
                            </span>
                            <span className="shrink-0 text-xs text-muted">
                              {routeText(r)}
                            </span>
                            {r.requester === me && r.maker !== me && (
                              <span className="shrink-0 rounded-md bg-fill-2 px-1.5 text-[11px] text-muted">
                                내가 확인
                              </span>
                            )}
                          </span>
                          <span
                            className={`shrink-0 text-xs font-semibold ${TONE_TEXT[tone]}`}
                          >
                            {right}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </Page>
  );
}
