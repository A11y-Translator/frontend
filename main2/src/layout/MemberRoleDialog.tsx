// 원정대원 역할 바꾸기 (백엔드 PUT /projects/:id/members/:memberId/roles)
//  - 리더는 누구 역할이든, 원정대원은 자기 역할만 바꿀 수 있어요 (서버도 같은 규칙으로 막아요)
//  - 역할 없이 만든 원정대의 리더도 여기서 역할을 정해요 → 그 역할 방에서 대화할 수 있게
//  - 고르는 목록 = 이 원정대의 역할 (만들 때 · 시작하기에서 더한 기획 · QA 도 포함). 한 사람이 여러 역할을 맡을 수 있어요
import { useEffect, useId, useState, type FormEvent } from "react";
import { errorMessage } from "@/api/http";
import type { ProjectMember } from "@/api/types";
import { getSession } from "@/data/sessionStore";
import { memberRoles, setMemberRoles, useProject } from "@/data/projectStore";
import { roleInfo, type TeamRoleId } from "@/data/roles";
import { FIELD_LABEL, RequestDialog } from "@/pages/request/requestParts";
import { GhostButton, PrimaryButton } from "@/ui";
import { useToast } from "@/ui/toast";

export function MemberRoleDialog({
  member,
  open,
  onOpenChange,
}: {
  member: ProjectMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const toast = useToast();
  const project = useProject().detail;
  const current = member ? memberRoles(member) : [];
  const currentKey = current.join(",");
  const [pick, setPick] = useState<TeamRoleId[]>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isMe = member?.userId === getSession()?.user.id;

  useEffect(() => {
    if (!open) return;
    setPick(current);
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 역할 목록이 실제로 바뀔 때만 (currentKey)
  }, [open, currentKey]);
  const same = pick.length === current.length && pick.every((r) => current.includes(r));
  const toggle = (r: TeamRoleId) => setPick((p) => (p.includes(r) ? p.filter((x) => x !== r) : [...p, r]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!member || pick.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await setMemberRoles(member.id, pick);
      toast(
        `${isMe ? "내" : `${member.name}님`} 역할을 ${pick.map((r) => roleInfo(r).label).join(" · ")}(으)로 정했어요`,
      );
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const roles = (project?.roles ?? []).map((r) => (r.role ?? r.id) as TeamRoleId);

  return (
    <RequestDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isMe ? "내 역할 정하기" : `${member?.name ?? ""} 역할 바꾸기`}
      description={
        project
          ? `${project.name} · 맡은 역할의 방에서 대화할 수 있어요.`
          : "원정대 정보를 불러오는 중이에요."
      }
    >
      <form
        noValidate
        onSubmit={(e) => void submit(e)}
        className="flex flex-col gap-5"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className={`${FIELD_LABEL} mb-2`}>
            역할 <span className="font-medium text-muted">(여러 개 고를 수 있어요)</span>
          </legend>
          <div className="flex flex-wrap gap-1.5">
            {roles.map((r) => {
              const info = roleInfo(r);
              const on = pick.includes(r);
              return (
                <label
                  key={r}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary ${on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink hover:bg-fill-2"}`}
                >
                  <input
                    type="checkbox"
                    name={`${id}-role`}
                    value={r}
                    checked={on}
                    onChange={() => toggle(r)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ background: info.color }}
                  />
                  {info.label}
                  {current.includes(r) && (
                    <span className="text-[11px] opacity-70">(지금)</span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
        {pick.length === 0 && (
          <p className="text-xs text-muted">역할을 하나 이상 골라 주세요.</p>
        )}
        {error && (
          <p role="alert" className="text-xs font-medium text-blocked">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <GhostButton onClick={() => onOpenChange(false)}>취소</GhostButton>
          <PrimaryButton
            type="submit"
            disabled={busy || !member || pick.length === 0 || same}
          >
            {busy ? "바꾸는 중…" : "바꾸기"}
          </PrimaryButton>
        </div>
      </form>
    </RequestDialog>
  );
}
