// 팀원 "빈 자리 · 초대하기" → 초대 링크 만들기 (백엔드 POST /projects/:id/invitations)
//  - 리더만 만들 수 있어요 (아니면 안내 문구). 링크는 7일 동안, 한 사람이 한 번 쓰면 끝
//  - 이메일을 넣으면 그 사람만 쓸 수 있는 초대, 비우면 링크 초대
//  - 받은 사람은 /invite/<토큰> 에서 로그인(또는 가입)하고 참여하기 → 이 원정대의 그 역할(들)로 들어와요
//  - 한 사람에게 여러 역할을 맡길 수 있어요 (누른 빈 자리의 역할이 먼저 골라져 있어요)
import { useEffect, useId, useState, type FormEvent } from "react";
import { isMock } from "@/api/config";
import { errorMessage } from "@/api/http";
import type { Invitation } from "@/api/types";
import {
  createInvitation,
  hydrateProject,
  inviteRoleIds,
  inviteUrl,
  revokeInvitation,
  useProject,
} from "@/data/projectStore";
import { roleInfo, type TeamRoleId } from "@/data/roles";
import {
  FIELD_INPUT,
  FIELD_LABEL,
  RequestDialog,
} from "@/pages/request/requestParts";
import { GhostButton, PrimaryButton } from "@/ui";
import { useToast } from "@/ui/toast";

export function InviteDialog({
  role,
  open,
  onOpenChange,
}: {
  role: TeamRoleId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const toast = useToast();
  const project = useProject().detail;
  const r = roleInfo(role);
  // 초대할 역할 — 누른 빈 자리의 역할부터, 더 고를 수 있어요
  const [picked, setPicked] = useState<TeamRoleId[]>([role]);
  const allRoles = (project?.roles ?? []).map((x) => (x.role ?? x.id) as TeamRoleId);
  const toggle = (x: TeamRoleId) =>
    setPicked((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]));
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState<Invitation | null>(null);
  const roleIds = picked.flatMap(inviteRoleIds);
  const pending = (project?.invitations ?? []).filter(
    (i) =>
      i.status === "pending" &&
      i.roles.some((x) => x.role === role || x.id === role),
  );

  // 열 때 원정대 정보를 새로 불러와요 — 시작하기에서 방금 추가한 역할도 서버 번호(serverId)를 받아 초대할 수 있게
  useEffect(() => {
    if (open && !isMock) void hydrateProject();
  }, [open]);
  useEffect(() => {
    if (open) return;
    setEmail("");
    setError("");
    setMade(null);
    setPicked([role]);
  }, [open, role]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setMade(
        await createInvitation({ email: email.trim() || undefined, roleIds }),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(token));
      toast("초대 링크를 복사했어요");
    } catch {
      toast("복사하지 못했어요 · 링크를 직접 선택해 복사해 주세요");
    }
  };

  return (
    <RequestDialog
      open={open}
      onOpenChange={onOpenChange}
      title={picked.length > 1 ? "팀원 초대" : `${r.label} 팀원 초대`}
      description={
        project
          ? `${project.name} · 링크는 7일 동안, 한 번 쓰면 끝나요.`
          : "원정대 정보를 불러오는 중이에요."
      }
    >
      {project && project.isLeader === false ? (
        <p className="rounded-xl bg-fill px-4 py-3 text-sm text-ink">
          초대는 원정대 리더만 만들 수 있어요. 리더에게 초대 링크를 부탁해
          주세요.
        </p>
      ) : made ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink">
            초대 링크를 만들었어요
            {made.roles.length > 0 ? ` · ${made.roles.map((x) => roleInfo((x.role ?? x.id) as TeamRoleId).label).join(" · ")}` : ""}
            {made.email ? ` · ${made.email} 만 쓸 수 있어요` : ""}.
          </p>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={inviteUrl(made.token)}
              aria-label="초대 링크"
              onFocus={(e) => e.currentTarget.select()}
              className={`${FIELD_INPUT} font-mono text-xs`}
            />
            <PrimaryButton
              className="px-4 py-3"
              onClick={() => void copy(made.token)}
            >
              복사
            </PrimaryButton>
          </div>
          {isMock && (
            <p className="text-xs text-muted">
              목업 모드라 링크를 열면 예시 초대 화면만 보여요.
            </p>
          )}
          <div className="flex justify-end">
            <GhostButton onClick={() => onOpenChange(false)}>닫기</GhostButton>
          </div>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => void submit(e)}
          className="flex flex-col gap-5"
        >
          <fieldset className="flex flex-col gap-2">
            <legend className={`${FIELD_LABEL} mb-2`}>
              맡길 역할 <span className="font-medium text-muted">(여러 개 고를 수 있어요)</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {(allRoles.length > 0 ? allRoles : [role]).map((x) => {
                const info = roleInfo(x);
                const on = picked.includes(x);
                return (
                  <label
                    key={x}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary ${on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink hover:bg-fill-2"}`}
                  >
                    <input type="checkbox" checked={on} onChange={() => toggle(x)} className="sr-only" />
                    <span aria-hidden className="size-2 rounded-full" style={{ background: info.color }} />
                    {info.label}
                    {on && <span aria-hidden>✓</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-email`} className={FIELD_LABEL}>
              받는 사람 이메일{" "}
              <span className="font-medium text-muted">
                (선택 · 비우면 링크로)
              </span>
            </label>
            <input
              id={`${id}-email`}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="off"
              className={FIELD_INPUT}
            />
            {picked.length > 0 && roleIds.length < picked.length && (
              <p className="text-xs text-muted">
                고른 역할 중 서버 번호를 아직 못 받은 역할이 있어요. 그 역할은
                빼고 초대돼요. (백엔드가 serverId 를 줘야 추가한 역할로 초대할
                수 있어요)
              </p>
            )}
          </div>
          {pending.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-semibold text-ink">
                대기 중인 {r.label} 초대
              </h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {pending.map((i) => (
                  <li
                    key={i.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-fill px-3 py-2 text-xs text-ink"
                  >
                    <span className="truncate">{i.email ?? "링크 초대"}</span>
                    <span className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => void copy(i.token)}
                        className="rounded-full border border-line px-2 py-0.5 hover:bg-fill-2"
                      >
                        링크 복사
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void revokeInvitation(i.id).then(
                            () => toast("초대를 취소했어요"),
                            (err: unknown) => toast(errorMessage(err)),
                          )
                        }
                        className="rounded-full border border-line px-2 py-0.5 text-blocked hover:bg-fill-2"
                      >
                        취소
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && (
            <p role="alert" className="text-xs font-medium text-blocked">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <GhostButton onClick={() => onOpenChange(false)}>취소</GhostButton>
            <PrimaryButton type="submit" disabled={busy || !project || picked.length === 0}>
              {busy ? "만드는 중…" : "초대 링크 만들기"}
            </PrimaryButton>
          </div>
        </form>
      )}
    </RequestDialog>
  );
}
