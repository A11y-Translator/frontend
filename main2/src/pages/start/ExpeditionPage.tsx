// (디자인 없음 · 추천 루트 3D 산을 그대로 씀) 원정 진행 — 이미 출발한 원정의 "지금 어디까지 왔나"
//  - 사이드바 깃발(시작하기) · 깃발에 올리면 뜨는 원정 고르기에서 진행 중인 원정을 고르면 이 화면
//    (새 원정은 그대로 시작하기 → 추천 루트 → 출발하기)
//  - 머리줄: 원정 이름 · 진행률 · 마감
//  - 3D 산: 출발부터 지금까지 온 만큼 루트를 연두로 칠해요 (boardLive 의 routeProgress)
//      · 앞에서부터 완료된 체크포인트까지는 다 · 진행 중인 체크포인트는 그 구간 일을 끝낸 비율만큼
//  - 핀 = 체크포인트 상태 색(완료 · 진행 중 · 막힘 · 예정). 누르면 메인보드 원정대 흐름처럼 그 구간 일 페이지로 (checkpointHref)
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SUMMIT } from "@/data/mock";
import { checkpointRanges, deadlineText, usePlan } from "@/data/planStore";
import { useRequests } from "@/data/requestStore";
import { useWorkspace } from "@/data/sessionStore";
import { Page } from "@/layout/Page";
import { GlassPanel, Mono, PageHeader } from "@/ui";
import {
  checkpointHref,
  routeProgress,
  STEP_TEXT,
  stepKind,
  type StepKind,
} from "@/pages/board/boardLive";
import { makeRouteStops, Mountain3D, type PinInfo } from "./Mountain3D";

/** 어두운 산 위 핀 머리 색 */
const TONE_3D: Record<StepKind, string> = {
  done: "bg-summit text-on-summit",
  progress: "bg-pin-now text-on-light ring-2 ring-summit",
  blocked: "bg-danger text-white",
  later: "bg-checkpoint text-on-light",
};
/** 오른쪽 목록의 상태 글자 색 */
const TONE_TEXT: Record<StepKind, string> = {
  done: "bg-summit/40 text-ink",
  progress: "bg-primary text-on-primary",
  blocked: "bg-danger text-white",
  later: "bg-fill-3 text-muted",
};

export function ExpeditionPage() {
  const navigate = useNavigate();
  const plan = usePlan();
  const cards = useRequests();
  const name = useWorkspace().current.name;
  const deadline = deadlineText(plan);
  const ranges = checkpointRanges(plan);
  const cps = plan.checkpoints;
  const [hover, setHover] = useState<string | null>(null);

  const steps = cps.map((c, i) => ({
    ...c,
    no: i + 1,
    kind: stepKind(i + 1, cards),
    range: ranges[i],
  }));
  const progress = routeProgress(cps.length, cards);
  const doneCount = steps.filter((s) => s.kind === "done").length;
  const pct = Math.round(
    (Math.min(progress, cps.length + 1) / (cps.length + 1)) * 100,
  );

  const stops = useMemo(
    () => makeRouteStops(cps.map((c) => ({ id: c.id }))),
    [cps],
  );
  const pins: PinInfo[] = [
    {
      id: "start",
      label: "S",
      name: "출발 · 베이스 캠프",
      callout: { strong: "출발", text: "" },
    },
    ...steps.map((s) => ({
      id: s.id,
      label: String(s.no),
      tone: TONE_3D[s.kind],
      name: `${s.no}. ${s.name} — ${STEP_TEXT[s.kind]} · 이 구간 일 보기`,
    })),
    {
      id: "summit",
      label: "정상",
      name: `정상 · ${SUMMIT.name} (${deadline.short})`,
      callout: { strong: "정상", text: deadline.short },
    },
  ];
  const open = (id: string) => {
    if (id === "start" || id === "summit") return;
    const s = steps.find((x) => x.id === id);
    if (s) navigate(checkpointHref(s.no, cards));
  };

  return (
    <Page>
      <PageHeader
        title={name}
        sub={`정상까지 ${pct}% · 체크포인트 ${cps.length}개 중 ${doneCount}개 완료 · 마감 ${deadline.short}`}
        right={
          <Link
            to="/start/route?edit=1"
            className="rounded-full border border-line bg-surface px-4 py-2 text-[13px] font-medium text-ink hover:bg-fill-3"
          >
            루트 수정
          </Link>
        }
      />

      <div className="mt-[clamp(16px,3vh,24px)] grid min-h-0 flex-1 grid-cols-1 items-stretch gap-[19px] @4xl:grid-cols-[minmax(0,1fr)_316px]">
        <section
          aria-labelledby="expedition-map-title"
          className="theme-dark relative flex h-[clamp(420px,70vh,640px)] flex-col overflow-hidden rounded-[32px] @4xl:h-auto @4xl:min-h-[420px]"
          style={{
            backgroundImage:
              "radial-gradient(90% 70% at 50% 0%, rgb(140 128 119 / 0.42), rgb(140 128 119 / 0) 70%), linear-gradient(180deg, #24201d 0%, #1b1816 100%)",
          }}
        >
          <div className="pointer-events-none relative z-10 flex flex-col gap-2 px-7 pt-6">
            <p className="text-xs font-medium text-muted">원정 진행</p>
            <h2
              id="expedition-map-title"
              className="text-lg leading-tight font-bold tracking-[-0.02em] text-ink"
            >
              {progress >= cps.length + 1
                ? "정상에 도착했어요"
                : `지금 ${Math.min(cps.length, Math.floor(progress) + 1)}번 구간을 오르는 중`}
            </h2>
            {/* 진행 막대 */}
            <div
              role="progressbar"
              aria-label="정상까지 진행률"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-40 overflow-hidden rounded-full bg-white/10"
            >
              <div
                className="h-full rounded-full bg-summit"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
          <Mountain3D
            stops={stops}
            pins={pins}
            selected={hover}
            onSelect={open}
            progress={progress}
            className="-mt-4 min-h-0 flex-1 pb-4"
          />
        </section>

        <GlassPanel className="flex min-h-0 flex-col gap-4 px-5 pt-6 pb-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-bold text-ink">체크포인트</h2>
            <p className="text-xs text-muted">누르면 그 구간의 일로 가요.</p>
          </div>
          <ol className="m-0 flex min-h-0 flex-1 list-none flex-col gap-[9.6px] overflow-y-auto p-0">
            {steps.map((s) => (
              <li key={s.id}>
                <Link
                  to={checkpointHref(s.no, cards)}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(s.id)}
                  onBlur={() => setHover(null)}
                  className={`flex w-full flex-col gap-1.5 rounded-xl border px-[15px] py-[11px] transition-colors ${hover === s.id ? "border-ink/40 bg-fill-3" : "border-line bg-fill hover:bg-fill-3"}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 leading-none">
                      <Mono className="text-[11.5px] text-muted">{s.no}</Mono>
                      <span className="truncate text-[12.5px] font-bold text-ink">
                        {s.name}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${TONE_TEXT[s.kind]}`}
                    >
                      {STEP_TEXT[s.kind]}
                    </span>
                  </span>
                  {s.range && (
                    <Mono className="text-[10.5px] text-muted">{s.range}</Mono>
                  )}
                </Link>
              </li>
            ))}
            <li>
              <div
                className="theme-dark flex w-full flex-col items-start gap-1 rounded-xl px-[15px] py-[11.5px]"
                style={{
                  background:
                    "linear-gradient(135deg, #2a2522 0%, #1b1816 100%)",
                }}
              >
                <span className="text-[12.5px] leading-none font-bold text-ink">
                  정상 <span className="ml-1 font-semibold">{SUMMIT.name}</span>
                </span>
                <Mono className="text-[10.5px] text-muted">
                  {deadline.short}
                </Mono>
              </div>
            </li>
          </ol>
          <Link
            to="/board"
            className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-[14px] font-semibold text-on-primary hover:brightness-125"
          >
            메인보드로
          </Link>
        </GlassPanel>
      </div>
    </Page>
  );
}
