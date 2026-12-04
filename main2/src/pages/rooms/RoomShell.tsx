// 방(원정대 채널) 공통 틀 — 전체 · 디자인 · 프론트 · 백 방이 모두 이 틀을 씁니다.
// (Figma 최종 · 오름 "05 전체 원정대 / 06 디자인 / 07 프론트": 제목 → 왼쪽 대화 패널 + 오른쪽 패널)
//
// ── 쓰는 법 ─────────────────────────────────────────────────────────────
//   const feed = useRoomFeed(FRONT_ROOM.feed, 'front')   // ./useRoomFeed — 예시 대화 + 보낸 메시지 + 넘겨주기 이벤트
//   <RoomShell title="프론트" count="4명" icon={<img …/>}
//     feed={<RoomFeed label="프론트 방 대화" items={feed.items} live={feed.live}
//                     composer={{ placeholder: '메시지 입력', onSend: feed.send }} />}
//     side={<SidePanel title="현재 흐름">…</SidePanel>}   // ./RoomSidePanel
//   >
//     {모달 · 시트 등 방 위에 띄울 것}                    // children — 틀 맨 끝에 그대로 렌더
//   </RoomShell>
//
// ── 내보내는 것 ─────────────────────────────────────────────────────────
// RoomShell   title: string            방 이름 (h1)
//             count: string            인원 ("6명")
//             icon?: ReactNode         제목 앞 색 점 (장식 — alt="" 이미지)
//             headerExtra?: ReactNode  제목 줄에 덧붙일 것 (GitHub 연결 칩, "요청 보내기" 버튼 등)
//             feed: ReactNode          왼쪽 칸 (보통 <RoomFeed/>)
//             side: ReactNode          오른쪽 칸 (보통 <SidePanel/>)
//             gap?: 'normal'|'tight'   두 칸 사이 (32px · 전체 방은 16px)
//             children?: ReactNode     방 위에 띄울 모달/오버레이
// RoomFeed    label: string            패널 이름 (화면낭독기용)
//             items: FeedItem[]        날짜 · 메시지 · 이벤트 (./roomData 의 타입)
//             composer: ComposerProps  아래 입력칸
//             live?: string            aria-live 로 읽어 줄 문구 (useRoomFeed().live)
//             density?: 'cozy'|'compact'  간격 (compact = 전체 방: 아바타 30 · 간격 18)
//             showRoomChip?: boolean   이름 앞에 방 칩(디자인/프론트/백) 표시
//             gapClass?: string        항목 사이 간격 클래스 (기본은 density 에 따름)
//             children?: ReactNode     있으면 목록 대신 이것을 가운데에 그림 (비어 있음 · 불러오는 중 · 실패)
//             handoff?: RoomHandoff    링크가 붙은 이 방 메시지에 "넘겨주기" 버튼을 붙임 (./useRoomHandoff 의 값 그대로)
// MessageRow  item: MessageItem · compact?: boolean · showRoomChip?: boolean · handoff?: RoomHandoff   (li)
// EventRow    item: EventItem                                                     (li)
// Composer    placeholder: string · onSend(text) · label?: string(기본 "메시지 입력")
//             leading?: ReactNode(입력칸 앞 칩) · inputRef?: Ref<HTMLInputElement> · disabled?: boolean
// useRoomFeed(initial, room) → { items, send(text, note?, to?), append(item, announce?), announce(text), live }   (./useRoomFeed)
//   · 보낸 메시지는 저장소(@/data/roomStore)에, 요청 · 넘겨주기 · 수정 요청 · 확인 · 막힘 줄은 카드 기록(./roomEvents)에서 와요.
import { myMember, useMyRole, useMyRoles, useProject } from "@/data/projectStore";
import { MemberRoleDialog } from "@/layout/MemberRoleDialog";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Link } from "react-router-dom";
import { AttachmentView, HandoffBadge } from "./RoomAttachments";
import type {
  EventItem,
  FeedItem,
  HandoffAttachment,
  MessageItem,
} from "./roomData";
import { roleInfo, type TeamRoleId } from "@/data/roles";

/* ───────── 틀 ───────── */

export interface RoomShellProps {
  /** 어느 방인지 ('all' = 전체 원정대) — 제목 옆에 "대화 | 버전 비교" 탭이 붙어요 */
  room?: "all" | TeamRoleId;
  title: string;
  count: string;
  icon?: ReactNode;
  headerExtra?: ReactNode;
  feed: ReactNode;
  side: ReactNode;
  gap?: "normal" | "tight";
  children?: ReactNode;
}

export function RoomShell({
  room,
  title,
  count,
  icon,
  headerExtra,
  feed,
  side,
  gap = "normal",
  children,
}: RoomShellProps) {
  return (
    // 넓으면(@4xl↑) 화면 높이에 딱 맞추고 대화만 안에서 스크롤, 좁으면 한 줄로 쌓여 페이지가 스크롤
    <div className="flex w-full shrink-0 flex-col px-(--gutter) pt-(--page-top) pb-[19px] @4xl:min-h-[560px] @4xl:flex-[1_1_0%]">
      <header className="relative flex flex-wrap items-center gap-x-3 gap-y-2 pl-1.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon}
          <h1 className="text-[clamp(22px,1rem+1.2vw,28px)] leading-[1.2] font-bold tracking-[-0.02em] text-ink">
            {title}
          </h1>
          <p className="text-lg leading-normal text-muted">
            <span className="sr-only">인원 </span>
            {count}
          </p>
        </div>
        {room && <RoomViewTabs room={room} current="chat" />}
        {headerExtra}
      </header>

      <div
        className={`mt-[15px] grid min-h-0 flex-1 @4xl:grid-cols-[minmax(0,724fr)_minmax(0,404fr)] @4xl:grid-rows-[minmax(0,1fr)] ${
          gap === "tight" ? "gap-4" : "gap-4 @5xl:gap-8"
        }`}
      >
        {feed}
        {side}
      </div>
      {children}
    </div>
  );
}

/** 제목 줄 "요청 보내기" 링크 모양 (GhostButton 을 제목 줄에 맞게 조금 작게) */
export const REQUEST_ENTRY =
  "inline-flex items-center justify-center rounded-full border border-line px-3.5 py-2 text-[13px] leading-none font-semibold whitespace-nowrap text-ink transition hover:bg-fill-2";

/** 메시지 아래 작은 "넘겨주기" 버튼 (요청 모달의 "+ 링크" 칩과 같은 모양) */
const HANDOFF_ENTRY =
  "rounded-[14px] border border-line bg-fill-3 px-2.5 py-1.5 text-xs leading-normal font-medium whitespace-nowrap text-muted hover:text-ink";

/** 유리 패널 모양 (GlassPanel 과 같은 값 — section 으로 쓰려고 클래스만 공유) */
export const ROOM_PANEL =
  "glass-edge rounded-3xl border border-line-soft bg-glass backdrop-blur-[14px]";

/* ───────── 대화 패널 ───────── */

export interface RoomFeedProps {
  label: string;
  items: FeedItem[];
  composer: ComposerProps;
  live?: string;
  density?: "cozy" | "compact";
  showRoomChip?: boolean;
  gapClass?: string;
  children?: ReactNode;
  handoff?: RoomHandoff;
  /** 역할 방이면 그 역할. 내 역할과 다르면 대화는 막고 "요청 보내기"만 열어 둬요 (전체 방은 비워 둠 → 누구나 대화) */
  room?: TeamRoleId;
}

/** 대화 → 카드 전환 (기획안 §7-3): 링크가 있는 메시지에서 '넘겨주기' */
export interface HandoffLink {
  /** 항목 이름으로 쓸 링크 이름 */
  name: string;
  /** 카드에 붙일 링크 칩 글자 ("Figma  마이페이지 시안") */
  label: string;
}
export interface RoomHandoff {
  /** 이 방(보내는 역할)의 메시지에만 버튼이 붙음 */
  room: TeamRoleId;
  /** 이미 넘겨준 메시지 → 그 자리에 보여 줄 배지 */
  done: Record<string, HandoffAttachment>;
  onStart: (item: MessageItem, link: HandoffLink) => void;
}

/** 메시지에 붙은 첫 링크 (Figma 미리보기 · PR 카드 · 링크 칩) */
function handoffLink(item: MessageItem): HandoffLink | null {
  for (const a of item.attachments ?? []) {
    if (a.type === "figma")
      return { name: a.title, label: `Figma  ${a.title}` };
    if (a.type === "pr")
      return {
        name: a.title.replace(/^#\d+\s*/, ""),
        label: `GitHub  PR ${a.title.match(/^#\d+/)?.[0] ?? a.title}`,
      };
    if (a.type === "link")
      return {
        name: a.title.replace(/^#\d+\s*/, ""),
        label: `${a.source === "FIGMA" ? "Figma" : "GitHub"}  ${a.title}`,
      };
  }
  return null;
}

export function RoomFeed({
  label,
  items,
  composer,
  live = "",
  density = "cozy",
  showRoomChip = false,
  gapClass,
  children,
  handoff,
  room,
}: RoomFeedProps) {
  const compact = density === "compact";
  // 내 역할: 서버 모드는 원정대 멤버 정보 (null = 맡은 역할 없음 → 어느 역할 방에서도 읽기만)
  const me = useMyRole();
  const mine = useMyRoles();
  // 다른 역할의 방: 읽기만 · 대화 대신 요청 (내 방이 아니면 넘겨주기 버튼도 숨김). 여러 역할을 맡으면 그 방 모두 내 방
  const locked = !!room && mine !== undefined && !mine.includes(room);
  const scroller = useRef<HTMLDivElement>(null);
  const count = useRef(items.length);

  // 처음 열 때: 예시 대화 뒤에 쌓인 것이 있으면 최신(맨 아래)부터 보이게
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, []);

  // 새 항목이 붙으면 맨 아래로
  useEffect(() => {
    if (items.length > count.current)
      scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
    count.current = items.length;
  }, [items.length]);

  return (
    <section
      aria-label={label}
      className={`${ROOM_PANEL} flex h-[clamp(480px,calc(100dvh-200px),750px)] min-h-0 min-w-0 flex-col gap-4 px-4 pb-5 @2xl:px-7 @4xl:h-auto ${compact ? "pt-[22px]" : "pt-6"}`}
    >
      {/* 안쪽만 스크롤 (포커스 테두리가 잘리지 않게 살짝 여유) */}
      <div
        ref={scroller}
        tabIndex={children ? undefined : 0}
        aria-label={children ? undefined : `${label} 목록`}
        role={children ? undefined : "group"}
        className="-mx-1.5 flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pb-1"
      >
        {children ? (
          <div className="flex flex-1 items-center justify-center py-4">
            {children}
          </div>
        ) : (
          <ol
            className={`flex flex-col items-start ${gapClass ?? (compact ? "gap-[18px]" : "gap-[22px]")}`}
          >
            {items.map((item) =>
              item.kind === "date" ? (
                <li
                  key={item.id}
                  className="w-full text-center text-xs leading-normal font-medium text-muted"
                >
                  {item.label}
                </li>
              ) : item.kind === "message" ? (
                <MessageRow
                  key={item.id}
                  item={item}
                  compact={compact}
                  showRoomChip={showRoomChip}
                  handoff={locked ? undefined : handoff}
                />
              ) : (
                <EventRow key={item.id} item={item} />
              ),
            )}
          </ol>
        )}
      </div>
      {locked && room ? (
        <ReadOnlyBar room={room} me={me ?? null} />
      ) : (
        <Composer {...composer} />
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {live}
      </p>
    </section>
  );
}

/* ───────── 메시지 한 줄 ───────── */

export function MessageRow({
  item,
  compact = false,
  showRoomChip = false,
  handoff,
}: {
  item: MessageItem;
  compact?: boolean;
  showRoomChip?: boolean;
  handoff?: RoomHandoff;
}) {
  const role = roleInfo(item.role);
  // 넘겨주기 버튼: 이 방 사람이 올린, 링크가 있고 아직 넘겨주지 않은 메시지에만
  const sent = handoff?.done[item.id];
  const link =
    handoff &&
    !sent &&
    item.role === handoff.room &&
    !item.attachments?.some((a) => a.type === "handoff")
      ? handoffLink(item)
      : null;
  return (
    <li className="flex w-full items-start gap-3">
      <span
        aria-hidden
        className={`flex shrink-0 items-center justify-center rounded-full bg-fill-3 text-[13px] font-semibold text-ink ${compact ? "size-[30px]" : "size-8"}`}
      >
        {item.author.slice(0, 1)}
      </span>
      <div
        className={`flex min-w-0 flex-1 flex-col items-start ${compact ? "gap-1.5" : "gap-2"}`}
      >
        <div className="flex flex-wrap items-center gap-2 leading-normal">
          {showRoomChip && (
            <span
              className="rounded-[8.5px] px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
              style={{ background: role.bg, color: role.color }}
            >
              {role.label}
              <span className="sr-only"> 방</span>
            </span>
          )}
          <span className="text-[13px] font-semibold text-ink">
            {item.author}
          </span>
          <span
            className={
              item.timeStyle === "clock"
                ? "font-mono text-[11px] font-medium text-muted"
                : "text-xs text-muted"
            }
          >
            {item.time}
          </span>
        </div>
        <p className="max-w-full text-sm leading-normal break-words text-ink">
          {item.text}
        </p>
        {item.attachments?.map((a, i) => (
          <AttachmentView key={i} item={a} />
        ))}
        {sent && <HandoffBadge id={`handoff-${item.id}`} item={sent} />}
        {handoff && link && (
          <button
            type="button"
            id={`handoff-start-${item.id}`}
            onClick={() => handoff.onStart(item, link)}
            aria-haspopup="dialog"
            className={HANDOFF_ENTRY}
          >
            넘겨주기
            <span className="sr-only"> — {link.name}</span>
          </button>
        )}
      </div>
    </li>
  );
}

/* ───────── 이벤트 한 줄 (넘겨주기 · 요청 · GitHub) ───────── */

const EVENT: Record<
  EventItem["tone"],
  { box: string; chip: string; text: string }
> = {
  handoff: {
    box: "rounded-xl border-line bg-fill",
    chip: "rounded-[8.5px] bg-role-front-bg px-[7px] py-0.5 text-[11px] font-semibold text-checkpoint-text",
    text: "font-medium text-ink",
  },
  request: {
    box: "rounded-[16.5px] border-danger/25 bg-danger/10",
    chip: "rounded-[8.5px] border border-danger/25 bg-danger/10 px-[7px] py-0.5 text-[11px] font-semibold text-blocked",
    text: "font-semibold text-danger",
  },
  github: {
    box: "rounded-xl border-line bg-fill",
    chip: "rounded-lg border border-line bg-fill-3 px-[5px] py-px font-mono text-[10px] font-medium tracking-[0.4px] text-ink",
    text: "font-medium text-muted",
  },
};

export function EventRow({ item }: { item: EventItem }) {
  const tone = EVENT[item.tone];
  const cls = `flex max-w-full flex-wrap items-center gap-2 border px-3 py-2 leading-normal ${tone.box}`;
  const body = (
    <>
      <span className={`shrink-0 whitespace-nowrap ${tone.chip}`}>
        {item.chip}
      </span>
      <span className={`text-xs ${tone.text}`}>{item.text}</span>
    </>
  );
  return (
    <li className="max-w-full">
      {item.to ? (
        <Link to={item.to} className={`${cls} transition hover:brightness-125`}>
          {body}
        </Link>
      ) : (
        <p className={cls}>{body}</p>
      )}
    </li>
  );
}

/* ───────── 다른 역할의 방: 대화 대신 요청 ───────── */

/** 방 제목 줄 "요청 보내기" 주소: 내 방이면 그 방에서 다른 역할에게, 다른 역할의 방이면 그 역할에게 (모달은 지금 방 위에) */
export function useRequestHref(room: TeamRoleId) {
  const me = useMyRole();
  const mine = useMyRoles();
  return !me || mine?.includes(room)
    ? `/requests/new?room=${room}`
    : `/requests/new?room=${me}&to=${room}&on=${room}`;
}

/** 입력칸 자리에 놓는 안내 줄 — 이 방 역할에게 요청 보내기 (요청하기 모달은 지금 방 위에 열려요) */
/** 이 원정대에서 맡은 역할이 없을 때 — 여기서 바로 내 역할을 정해요 (MemberRoleDialog) */
function NoRoleBar() {
  const [open, setOpen] = useState(false);
  const meMember = myMember(useProject().detail);
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line bg-fill py-2.5 pr-2.5 pl-3">
      <p className="min-w-0 text-[13px] leading-normal text-muted">
        이 원정대에서 아직 맡은 역할이 없어서 역할 방에서는 대화할 수 없어요.
      </p>
      {meMember && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="shrink-0 rounded-[15px] bg-primary px-3.5 py-[7px] text-[13px] leading-normal font-semibold whitespace-nowrap text-on-primary transition hover:brightness-105"
        >
          내 역할 정하기
        </button>
      )}
      <MemberRoleDialog member={meMember ?? null} open={open} onOpenChange={setOpen} />
    </div>
  );
}

function ReadOnlyBar({
  room,
  me,
}: {
  room: TeamRoleId;
  me: TeamRoleId | null;
}) {
  if (!me) return <NoRoleBar />;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line bg-fill py-2.5 pr-2.5 pl-3">
      <p className="flex min-w-0 items-center gap-2 text-[13px] leading-normal text-muted">
        <svg
          aria-hidden
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          className="shrink-0"
        >
          <rect x="2.5" y="6.2" width="9" height="6" rx="1.5" />
          <path d="M4.6 6.2V4.6a2.4 2.4 0 0 1 4.8 0v1.6" />
        </svg>
        <span>
          {roleInfo(room).label} 방은 {roleInfo(room).label} 역할만 대화할 수
          있어요. 필요한 게 있으면 요청을 보내 주세요.
          <span className="sr-only"> (나는 {roleInfo(me).label} 역할)</span>
        </span>
      </p>
      <Link
        to={`/requests/new?room=${me}&to=${room}&on=${room}`}
        className="shrink-0 rounded-[15px] bg-primary px-3.5 py-[7px] text-[13px] leading-normal font-semibold whitespace-nowrap text-on-primary transition hover:brightness-105"
      >
        {roleInfo(room).label}에 요청 보내기
      </Link>
    </div>
  );
}

/* ───────── 입력칸 ───────── */

export interface ComposerProps {
  placeholder: string;
  onSend: (text: string) => void;
  /** 화면낭독기용 이름 (기본 "메시지 입력") */
  label?: string;
  /** 입력칸 앞에 놓을 것 (전체 방의 "보낼 곳" 칩) */
  leading?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
}

export function Composer({
  placeholder,
  onSend,
  label = "메시지 입력",
  leading,
  inputRef,
  disabled = false,
}: ComposerProps) {
  const [text, setText] = useState("");

  // Enter · 보내기 버튼 → 목록에 추가하고 입력칸 비움
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText("");
  };

  return (
    <form
      onSubmit={submit}
      className="flex shrink-0 items-center gap-2.5 rounded-xl border border-line py-2.5 pr-2.5 pl-3 focus-within:border-ink/20"
    >
      {leading}
      <input
        ref={inputRef}
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={label}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        enterKeyHint="send"
        className="min-w-0 flex-1 rounded bg-transparent text-sm leading-normal text-ink placeholder:text-muted disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={disabled}
        className="shrink-0 rounded-[15px] bg-primary px-3.5 py-[7px] text-[13px] leading-normal font-semibold whitespace-nowrap text-on-primary transition hover:brightness-105 active:brightness-95 disabled:opacity-50"
      >
        보내기
      </button>
    </form>
  );
}

/* ───────── 대화 | 버전 비교 탭 (모든 방 공통) ───────── */

/** 방 주소: 전체 원정대는 /rooms/all, 역할 방은 그 역할의 방 */
export const roomPath = (room: "all" | TeamRoleId) =>
  room === "all" ? "/rooms/all" : roleInfo(room).path;

/** 방 머리줄의 "대화 | 버전 비교" 탭 — 버전 비교 화면(compare/parts.tsx)도 같은 탭을 써요 */
export function RoomViewTabs({
  room,
  current,
  compareTo,
  simple = false,
}: {
  room: "all" | TeamRoleId;
  current: "chat" | "compare";
  /** 버전 비교 주소 (기본: 그 방의 /compare) */ compareTo?: string;
  simple?: boolean;
}) {
  const base = roomPath(room);
  const on = `bg-fill-3 text-[13px] font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)] ${simple ? "rounded-[13px] px-3 py-[5px]" : "rounded-xl px-2.5 py-1"}`;
  const off = `rounded-md text-[13px] font-medium whitespace-nowrap text-muted hover:text-ink ${simple ? "px-3 py-[5px]" : "px-2.5 py-1"}`;
  return (
    <nav
      aria-label="방 보기"
      className={`flex items-center gap-0.5 bg-fill-2 p-[3px] ${simple ? "rounded-2xl" : "rounded-[15px]"}`}
    >
      <Link
        to={base}
        aria-current={current === "chat" ? "page" : undefined}
        className={current === "chat" ? on : off}
      >
        대화
      </Link>
      <Link
        to={compareTo ?? `${base}/compare`}
        aria-current={current === "compare" ? "page" : undefined}
        className={current === "compare" ? on : off}
      >
        버전 비교
      </Link>
    </nav>
  );
}
