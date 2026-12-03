// 내 메뉴 "메시지" — 참여한 원정의 팀원들과 주고받은 개인 메시지
//  - 왼쪽: 대화 목록(최근 순 · 안 읽은 수) + 새 메시지 보낼 사람 고르기
//  - 오른쪽: 고른 사람 프로필 줄 + 메시지 전체 · 보내기
//  - 주소 ?to=이름 으로 바로 그 대화 (팀원 카드 · 프로필에서 이어 올 때)
import { DM_LOCAL_NOTE } from "@/data/dmStore";
import { useId } from "react";
import { useSearchParams } from "react-router-dom";
import { conversations, dmWhen, useDMs } from "@/data/dmStore";
import { ME } from "@/data/mock";
import { githubUrl, knownPeople, roleOf, usePersonInfo } from "@/data/people";
import { useRequests } from "@/data/requestStore";
import { roleInfo } from "@/data/roles";
import { useSession } from "@/data/sessionStore";
import { Page } from "@/layout/Page";
import { DmThread } from "@/layout/people";
import { Avatar, PageHeader } from "@/ui";
import { FIELD_INPUT } from "../request/requestParts";

export function MessagesPage() {
  const me = useSession()?.user.name ?? ME.name;
  const dms = useDMs();
  const cards = useRequests();
  const id = useId();
  const [params, setParams] = useSearchParams();
  const convos = conversations(dms, me);
  const peer = params.get("to") ?? convos[0]?.peer ?? "";
  const others = knownPeople(me, cards).filter(
    (n) => !convos.some((c) => c.peer === n),
  );
  const choose = (name: string) =>
    setParams(name ? { to: name } : {}, { replace: true });

  return (
    <Page>
      <PageHeader
        title="메시지"
        sub={
          DM_LOCAL_NOTE
            ? `참여한 원정의 팀원들과 주고받은 개인 메시지예요. ${DM_LOCAL_NOTE}`
            : "참여한 원정의 팀원들과 주고받은 개인 메시지예요."
        }
      />
      <div className="mt-5 grid min-h-0 flex-1 grid-cols-1 gap-4 @3xl:grid-cols-[280px_1fr]">
        <aside
          aria-label="대화 목록"
          className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-3"
        >
          <div className="flex flex-col gap-1.5 px-1">
            <label
              htmlFor={`${id}-new`}
              className="text-xs font-semibold text-ink"
            >
              새 메시지
            </label>
            <select
              id={`${id}-new`}
              value=""
              onChange={(e) => choose(e.target.value)}
              className={`${FIELD_INPUT} py-2 text-[13px]`}
            >
              <option value="">받는 사람 고르기</option>
              {others.map((n) => (
                <option key={n} value={n}>
                  {n} · {roleInfo(roleOf(n, cards) ?? "front").label}
                </option>
              ))}
            </select>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {convos.length === 0 && (
              <li className="px-2 py-3 text-xs text-muted">
                아직 주고받은 메시지가 없어요.
              </li>
            )}
            {convos.map((c) => (
              <li key={c.peer}>
                <button
                  type="button"
                  aria-current={c.peer === peer ? "true" : undefined}
                  onClick={() => choose(c.peer)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left ${c.peer === peer ? "bg-fill-2" : "hover:bg-fill"}`}
                >
                  <Avatar name={c.peer} size={32} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-ink">
                        {c.peer}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted">
                        {dmWhen(c.last.ts)}
                      </span>
                    </span>
                    <span className="truncate text-xs text-muted">
                      {c.last.from === me ? "나: " : ""}
                      {c.last.text}
                    </span>
                  </span>
                  {c.unread > 0 && (
                    <span className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-danger px-1.5 text-[10px] leading-5 font-bold text-white">
                      {c.unread}
                      <span className="sr-only">개 안 읽음</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section
          aria-label={peer ? `${peer}님과의 대화` : "대화"}
          className="flex min-h-[360px] flex-col gap-3 rounded-3xl border border-line bg-surface p-4"
        >
          {peer ? (
            <Conversation
              key={peer}
              peer={peer}
              role={roleOf(peer, cards) ?? "front"}
            />
          ) : (
            <p className="m-auto text-sm text-muted">
              왼쪽에서 대화를 고르거나 새 메시지를 보내 보세요.
            </p>
          )}
        </section>
      </div>
    </Page>
  );
}

function Conversation({ peer, role }: { peer: string; role: string }) {
  const info = usePersonInfo(peer);
  const r = roleInfo(role);
  return (
    <>
      <header className="flex items-center gap-3 border-b border-line pb-3">
        <Avatar name={peer} size={40} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-center gap-1.5">
            <h2 className="truncate text-[15px] font-bold text-ink">{peer}</h2>
            <span
              className="shrink-0 rounded-md px-1.5 text-[11px] font-medium"
              style={{ color: r.color, background: r.bg }}
            >
              {r.label}
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-2 text-xs text-muted">
            {info.email && <span className="truncate">{info.email}</span>}
            {info.github && (
              <a
                href={githubUrl(info.github)}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded font-mono hover:text-ink hover:underline"
              >
                @{info.github} ↗<span className="sr-only"> GitHub (새 탭)</span>
              </a>
            )}
          </span>
        </div>
      </header>
      <DmThread peer={peer} className="max-h-[min(60dvh,520px)] min-h-40" />
    </>
  );
}
