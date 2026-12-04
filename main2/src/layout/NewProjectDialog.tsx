// "프로젝트 추가하기" → 새 프로젝트 이름 정하기 (요청 보내기와 같은 모달 모양)
//  - 이름을 비워 두면 "새 프로젝트 1", "새 프로젝트 2" … 차례로
//  - 만들면 그 프로젝트로 바뀌고, 새 프로젝트라 시작하기부터 (data/sessionStore 의 createWorkspace)
//  - 역할: 디자인 · FE · BE 에 기획 · QA 같은 역할을 여기서 바로 더해요 (시작하기에서도 더할 수 있어요)
//  - 서버 모드: 만드는 사람(리더)이 맡을 역할을 여러 개 골라요 → POST /projects 의 roles · myRoles (안 고르면 역할 없이 들어가요)
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { isMock } from "@/api/config";
import { errorMessage } from "@/api/http";
import { hydrateAll } from "@/data/hydrate";
import { createServerProject } from "@/data/projectStore";
import { updatePlan } from "@/data/planStore";
import { roleInfo } from "@/data/roles";
import {
  createWorkspace,
  nextProjectName,
  useSession,
} from "@/data/sessionStore";
import {
  FIELD_INPUT,
  FIELD_LABEL,
  RequestDialog,
} from "@/pages/request/requestParts";
import { GhostButton, PrimaryButton } from "@/ui";
import { useToast } from "@/ui/toast";

type BaseRole = "design" | "front" | "back";
const BASE_ROLES: BaseRole[] = ["design", "front", "back"];
/** 빠르게 더할 수 있는 역할 (시작하기의 역할 추가와 같은 목록) */
const PRESETS = ["기획", "QA", "데이터", "마케팅"];
const CHIP =
  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium";

export function NewProjectDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const id = useId();
  const navigate = useNavigate();
  const toast = useToast();
  const [name, setName] = useState("");
  // 더한 역할 (이름) · 내가 맡을 역할 (기본 역할은 키, 더한 역할은 이름) — 여러 개
  const [extra, setExtra] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const sessionRole = useSession()?.user.role;
  const firstMine = () =>
    BASE_ROLES.includes(sessionRole as BaseRole) ? [sessionRole as string] : ["design"];
  const [mine, setMine] = useState<string[]>(firstMine);
  const fallback = nextProjectName();
  const input = useRef<HTMLInputElement>(null);
  // 열리면 바로 이름 칸에 (닫기 버튼 대신)
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => input.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  const change = (next: boolean) => {
    if (!next) {
      setName("");
      setExtra([]);
      setDraft("");
      setMine(firstMine());
    }
    onOpenChange(next);
  };
  const baseLabels = BASE_ROLES.map((r) => roleInfo(r).label);
  const taken = (label: string) => baseLabels.includes(label) || extra.includes(label);
  const addRole = (raw: string) => {
    const label = raw.trim().slice(0, 20);
    if (!label || taken(label)) return;
    setExtra((x) => [...x, label]);
    setDraft("");
  };
  const removeRole = (label: string) => {
    setExtra((x) => x.filter((l) => l !== label));
    setMine((m) => m.filter((k) => k !== label));
  };
  const toggleMine = (key: string) =>
    setMine((m) => (m.includes(key) ? m.filter((k) => k !== key) : [...m, key]));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    let label: string;
    if (isMock) {
      label = createWorkspace(name).name;
      // 새 프로젝트 일정에 더한 역할을 1명씩 넣어 둬요 (시작하기에서 인원을 고쳐요)
      if (extra.length > 0)
        updatePlan((p) => ({
          roles: [
            ...p.roles,
            ...extra.map((l, i) => ({ id: `r${Date.now().toString(36)}${i}`, label: l, people: 1 })),
          ],
        }));
    } else {
      // 서버: 원정대 만들기(POST /projects) → 서버가 그 원정대를 지금 원정대로 봐요 → 모두 다시 불러오기
      setBusy(true);
      setError("");
      try {
        const roles = [
          ...BASE_ROLES.map((r) => ({ label: roleInfo(r).label, role: r })),
          ...extra.map((l) => ({ label: l })),
        ];
        label = (await createServerProject(name.trim() || fallback, roles, mine)).name;
        await hydrateAll();
      } catch (err) {
        setError(errorMessage(err));
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    change(false);
    onCreated?.();
    navigate("/start");
    toast(`새 원정을 시작했어요 · ${label}`);
  };

  const all = [
    ...BASE_ROLES.map((r) => ({ key: r as string, label: roleInfo(r).label, color: roleInfo(r).color, base: true })),
    ...extra.map((l) => ({ key: l, label: l, color: "var(--color-muted)", base: false })),
  ];

  return (
    <RequestDialog
      open={open}
      onOpenChange={change}
      title="새 원정 시작"
      description="이름과 역할을 정하고, 시작하기에서 기획안 · 일정 · 인원을 넣어요."
    >
      <form
        noValidate
        onSubmit={(e) => void submit(e)}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-name`} className={FIELD_LABEL}>
            원정 이름 <span className="font-medium text-muted">(선택)</span>
          </label>
          <input
            ref={input}
            id={`${id}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`비워 두면 "${fallback}"`}
            maxLength={40}
            autoComplete="off"
            className={FIELD_INPUT}
          />
        </div>

        {/* 역할: 기본 3개 + 더하기 */}
        <fieldset className="flex flex-col gap-2">
          <legend className={`${FIELD_LABEL} mb-2`}>역할</legend>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {all.map((r) => (
              <li key={r.key} className={`${CHIP} border-line bg-surface text-ink`}>
                <span aria-hidden className="size-2 rounded-full" style={{ background: r.color }} />
                {r.label}
                {!r.base && (
                  <button
                    type="button"
                    onClick={() => removeRole(r.label)}
                    aria-label={`${r.label} 역할 빼기`}
                    className="-mr-1 rounded-full px-1 text-muted hover:text-ink"
                  >
                    ×
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.filter((l) => !taken(l)).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => addRole(l)}
                className={`${CHIP} border-dashed border-line text-muted hover:border-ink/40 hover:text-ink`}
              >
                + {l}
              </button>
            ))}
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addRole(draft);
                }
              }}
              placeholder="직접 입력 후 Enter"
              aria-label="역할 직접 추가"
              maxLength={20}
              className="h-[34px] w-36 rounded-full border border-line bg-surface px-3 text-[13px] text-ink outline-none focus:border-ink"
            />
            {draft.trim() && (
              <button
                type="button"
                onClick={() => addRole(draft)}
                disabled={taken(draft.trim())}
                className="rounded-full bg-fill-2 px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-fill-3 disabled:text-muted"
              >
                {taken(draft.trim()) ? "이미 있어요" : "추가"}
              </button>
            )}
          </div>
        </fieldset>

        {/* 내 역할: 여러 개 고를 수 있어요 (서버 모드) */}
        {!isMock && (
          <fieldset className="flex flex-col gap-2">
            <legend className={`${FIELD_LABEL} mb-2`}>
              내 역할 <span className="font-medium text-muted">(여러 개 고를 수 있어요)</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {all.map((r) => {
                const on = mine.includes(r.key);
                return (
                  <label
                    key={r.key}
                    className={`${CHIP} cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-primary ${on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink hover:bg-fill-2"}`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggleMine(r.key)}
                      className="sr-only"
                    />
                    <span aria-hidden className="size-2 rounded-full" style={{ background: r.color }} />
                    {r.label}
                    {on && <span aria-hidden>✓</span>}
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-muted">
              {mine.length === 0
                ? "역할 없이 만들면 역할 방에서 대화할 수 없어요. 나중에 정해도 돼요."
                : "고른 역할의 방에서 모두 대화할 수 있어요."}
            </p>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-xs font-medium text-blocked">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <GhostButton onClick={() => change(false)}>취소</GhostButton>
          <PrimaryButton type="submit" disabled={busy}>
            {busy ? "만드는 중…" : "만들기"}
          </PrimaryButton>
        </div>
      </form>
    </RequestDialog>
  );
}
