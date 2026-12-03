// 내 메뉴 "GitHub 연결 (선택)" — 내 GitHub 아이디를 넣으면 내 메뉴 바로가기 · 내 프로필에 보여요
import { isMock } from "@/api/config";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { githubId, setMyGithub, useMyGithub } from "@/data/people";
import {
  FIELD_INPUT,
  FIELD_LABEL,
  RequestDialog,
} from "@/pages/request/requestParts";
import { GhostButton, PrimaryButton } from "@/ui";
import { useToast } from "@/ui/toast";

export function GithubDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const toast = useToast();
  const current = useMyGithub();
  const [text, setText] = useState(current);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setText(current);
    const t = window.setTimeout(() => input.current?.select(), 0);
    return () => window.clearTimeout(t);
  }, [open, current]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = githubId(text);
    setMyGithub(next);
    onOpenChange(false);
    toast(next ? `GitHub 을 연결했어요 · @${next}` : "GitHub 연결을 뺐어요");
  };

  return (
    <RequestDialog
      open={open}
      onOpenChange={onOpenChange}
      title="내 GitHub"
      description={
        isMock
          ? "넣어 두면 내 메뉴에서 바로 가고, 팀원이 내 프로필에서 볼 수 있어요. 비워 두면 안 보여요."
          : "넣어 두면 내 메뉴에서 바로 가요. 임시 기능이라 이 브라우저에만 저장되고, 팀원에게는 아직 안 보여요."
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-gh`} className={FIELD_LABEL}>
            GitHub 아이디 또는 주소{" "}
            <span className="font-medium text-muted">(선택)</span>
          </label>
          <input
            ref={input}
            id={`${id}-gh`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="예: octocat 또는 https://github.com/octocat"
            autoComplete="off"
            spellCheck={false}
            className={FIELD_INPUT}
          />
        </div>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={() => onOpenChange(false)}>취소</GhostButton>
          <PrimaryButton type="submit">저장</PrimaryButton>
        </div>
      </form>
    </RequestDialog>
  );
}
