// 사람 관련 작은 화면들 — 메인보드 팀원 카드 · 메시지 화면에서 같이 써요.
//  - DmThread: 그 사람과 주고받은 개인 메시지 전체 + 보내기 칸
//  - ProfilePopover: 이름(아바타)을 누르면 작은 프로필 창 — 사진 · 역할 · 이메일 · GitHub · 메시지
//  - DmDialog: 팀원 줄의 작은 "메시지" 버튼 → 바로 보내기 창
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  DM_LOCAL_NOTE,
  dmWhen,
  markThreadRead,
  sendDM,
  threadWith,
  useDMs,
} from "@/data/dmStore";
import { githubUrl, usePersonInfo } from "@/data/people";
import { roleInfo, type TeamRoleId } from "@/data/roles";
import { useSession, useWorkspace } from "@/data/sessionStore";
import { RequestDialog } from "@/pages/request/requestParts";
import { Avatar } from "@/ui";

/** 원정 id → 이름 (지운 원정이면 비움) */
function useSpaceName() {
  const { list } = useWorkspace();
  return (id: string) => list.find((w) => w.id === id)?.name ?? "";
}

function useMyName() {
  return useSession()?.user.name ?? "";
}

/* ───────── 메시지 ───────── */

export function DmThread({
  peer,
  className = "max-h-56",
  focusOnOpen = false,
}: {
  peer: string;
  className?: string;
  focusOnOpen?: boolean;
}) {
  const dms = useDMs();
  const me = useMyName();
  const spaceName = useSpaceName();
  const thread = threadWith(dms.list, me, peer);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 열면 읽음 처리 · 맨 아래(최근)로
  useEffect(() => {
    markThreadRead(peer);
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [peer, thread.length]);
  useEffect(() => {
    if (focusOnOpen) inputRef.current?.focus();
  }, [focusOnOpen]);

  const send = () => {
    if (!text.trim()) return;
    sendDM(peer, text);
    setText("");
  };

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {thread.length === 0 ? (
        <p className="rounded-xl bg-fill px-3 py-4 text-center text-xs text-muted">
          아직 {peer}님과 주고받은 메시지가 없어요.
        </p>
      ) : (
        <ol
          ref={listRef}
          aria-label={`${peer}님과 주고받은 메시지`}
          className={`m-0 flex list-none flex-col gap-1.5 overflow-y-auto p-0 pr-1 ${className}`}
        >
          {thread.map((d, i) => {
            const mine = d.from === me;
            const where = spaceName(d.space);
            const prev = thread[i - 1];
            return (
              <li
                key={d.id}
                className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
              >
                {where && prev?.space !== d.space && (
                  <span className="mb-0.5 text-[10px] text-muted">{where}</span>
                )}
                <span
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-snug whitespace-pre-wrap ${mine ? "rounded-br-md bg-primary text-on-primary" : "rounded-bl-md bg-fill-2 text-ink"}`}
                >
                  <span className="sr-only">{mine ? "나" : peer}: </span>
                  {d.text}
                </span>
                <span className="mt-0.5 text-[10px] text-muted">
                  {dmWhen(d.ts)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {DM_LOCAL_NOTE && (
        <p className="text-[10.5px] text-muted">{DM_LOCAL_NOTE}</p>
      )}
      <form
        className="flex items-end gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label className="sr-only" htmlFor={`dm-${peer}`}>
          {peer}님에게 보낼 메시지
        </label>
        <textarea
          id={`dm-${peer}`}
          ref={inputRef}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter 보내기 · Shift+Enter 줄바꿈 (한글 조합 중에는 보내지 않음)
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="메시지 보내기"
          className="max-h-24 min-h-9 flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="h-9 shrink-0 rounded-xl bg-primary px-3 text-[13px] font-semibold text-on-primary disabled:opacity-40"
        >
          보내기
        </button>
      </form>
    </div>
  );
}

/* ───────── 프로필 ───────── */

function GithubLink({ id }: { id: string }) {
  return (
    <a
      href={githubUrl(id)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-ink hover:bg-fill-2"
    >
      GitHub <span aria-hidden>↗</span>
      <span className="sr-only">(새 탭)</span>
    </a>
  );
}

export function ProfileBody({
  name,
  role,
}: {
  name: string;
  role: TeamRoleId;
}) {
  const info = usePersonInfo(name);
  const me = useMyName();
  const r = roleInfo(role);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Avatar name={name} size={48} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-bold text-ink">
              {name}
            </span>
            {name === me && (
              <span className="shrink-0 rounded-md bg-primary px-1.5 text-[10px] font-semibold text-white">
                나
              </span>
            )}
          </span>
          <span
            className="w-fit rounded-md px-1.5 text-[11px] font-medium"
            style={{ color: r.color, background: r.bg }}
          >
            {r.label}
          </span>
        </div>
      </div>
      <dl className="m-0 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs">
        <dt className="text-muted">이메일</dt>
        <dd className="m-0 truncate text-ink">{info.email ?? "—"}</dd>
        {info.github && (
          <>
            <dt className="text-muted">GitHub</dt>
            <dd className="m-0 flex min-w-0 items-center gap-2">
              <span className="truncate font-mono text-ink">
                @{info.github}
              </span>
              <GithubLink id={info.github} />
            </dd>
          </>
        )}
      </dl>
      {name !== me && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-3">
          <h3 className="text-xs font-semibold text-ink">메시지</h3>
          <DmThread peer={name} className="max-h-48" />
        </div>
      )}
    </div>
  );
}

/** 누르면 작은 프로필 창이 열리는 단추 (children = 단추 안 내용) */
export function ProfilePopover({
  name,
  role,
  children,
  className = "",
}: {
  name: string;
  role: TeamRoleId;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger className={className}>
        {children}
        <span className="sr-only"> — 프로필 보기</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label={`${name} 프로필`}
          className="z-[70] max-h-(--radix-popover-content-available-height) w-[min(320px,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-[0_16px_40px_rgb(28_26_23/0.18)] outline-none"
        >
          <ProfileBody name={name} role={role} />
          <Popover.Close
            aria-label="닫기"
            className="absolute top-2.5 right-2.5 flex size-7 items-center justify-center rounded-full text-muted hover:bg-fill-2 hover:text-ink"
          >
            ✕
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** 팀원 줄의 작은 "메시지" 버튼 → 보내기 창 */
export function DmButton({
  name,
  role,
  unread = 0,
}: {
  name: string;
  role: TeamRoleId;
  unread?: number;
}) {
  const [open, setOpen] = useState(false);
  const r = roleInfo(role);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-fill-2"
      >
        <span aria-hidden>✉</span> 메시지
        <span className="sr-only"> {name}님에게 보내기</span>
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-4 font-bold text-white">
            {unread}
            <span className="sr-only">개 안 읽음</span>
          </span>
        )}
      </button>
      <RequestDialog
        open={open}
        onOpenChange={setOpen}
        title={`${name}님에게 메시지`}
        description={
          <span
            className="rounded-md px-1.5 text-[11px] font-medium"
            style={{ color: r.color, background: r.bg }}
          >
            {r.label}
          </span>
        }
      >
        <DmThread peer={name} className="max-h-[50dvh]" focusOnOpen />
      </RequestDialog>
    </>
  );
}
