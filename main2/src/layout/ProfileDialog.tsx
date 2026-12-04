// 내 메뉴 "프로필 수정" — 프로필 사진 · 이메일 · GitHub
//  - 백엔드에 프로필 수정 API 가 없어서 이 브라우저에만 저장해요 (data/myProfile · data/people)
//  - 사진: 고르면 128px 로 줄여 저장 → 아바타 자리에 보여요 · 빼기
//  - 이메일: 프로필에 보여 줄 이메일 (로그인 이메일은 그대로) · 비우면 로그인 이메일
//  - GitHub: 아이디나 주소 → 내 메뉴 바로가기 · 내 프로필
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { getMyProfile, setMyProfile, shrinkPhoto } from "@/data/myProfile";
import { githubId, setMyGithub, useMyGithub } from "@/data/people";
import { useSession } from "@/data/sessionStore";
import {
  FIELD_INPUT,
  FIELD_LABEL,
  RequestDialog,
} from "@/pages/request/requestParts";
import { GhostButton, PrimaryButton } from "@/ui";
import { useToast } from "@/ui/toast";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ProfileDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const toast = useToast();
  const user = useSession()?.user;
  const github = useMyGithub();
  const [photo, setPhoto] = useState<string | undefined>();
  const [email, setEmail] = useState("");
  const [gh, setGh] = useState("");
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  // 열 때마다 지금 값으로
  useEffect(() => {
    if (!open) return;
    const p = getMyProfile();
    setPhoto(p.photo);
    setEmail(p.email ?? user?.email ?? "");
    setGh(github);
    setError("");
  }, [open, user?.email, github]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("사진 파일(JPG · PNG 등)을 골라 주세요.");
    try {
      setPhoto(await shrinkPhoto(f));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "사진을 읽지 못했어요");
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const mail = email.trim();
    if (mail && !EMAIL.test(mail)) return setError("이메일 형식이 맞지 않아요. 예: name@example.com");
    // 로그인 이메일과 같으면 따로 저장하지 않아요
    setMyProfile({ photo: photo ?? null, email: mail && mail !== user?.email ? mail : null });
    setMyGithub(githubId(gh));
    onOpenChange(false);
    toast("프로필을 저장했어요");
  };

  const name = user?.name ?? "";

  return (
    <RequestDialog open={open} onOpenChange={onOpenChange} title="프로필 수정" description={name}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        {/* 프로필 사진 */}
        <div className="flex items-center gap-4">
          {photo ? (
            <img src={photo} alt="내 프로필 사진" width={64} height={64} className="size-16 shrink-0 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="flex size-16 shrink-0 items-center justify-center rounded-full bg-avatar text-2xl font-semibold text-avatar-text">
              {name.slice(0, 1)}
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              ref={file}
              type="file"
              accept="image/*"
              aria-label="프로필 사진 파일"
              className="sr-only"
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <GhostButton onClick={() => file.current?.click()}>{photo ? "사진 바꾸기" : "사진 올리기"}</GhostButton>
            {photo && <GhostButton onClick={() => setPhoto(undefined)}>사진 빼기</GhostButton>}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-email`} className={FIELD_LABEL}>
            이메일
          </label>
          <input
            id={`${id}-email`}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            autoComplete="email"
            className={FIELD_INPUT}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-gh`} className={FIELD_LABEL}>
            GitHub
          </label>
          <input
            id={`${id}-gh`}
            value={gh}
            onChange={(e) => setGh(e.target.value)}
            placeholder="아이디 또는 https://github.com/아이디"
            autoComplete="off"
            spellCheck={false}
            className={FIELD_INPUT}
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-blocked">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <GhostButton onClick={() => onOpenChange(false)}>취소</GhostButton>
          <PrimaryButton type="submit">저장</PrimaryButton>
        </div>
      </form>
    </RequestDialog>
  );
}
