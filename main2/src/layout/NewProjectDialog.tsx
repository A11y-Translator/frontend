// "프로젝트 추가하기" → 새 프로젝트 이름 정하기 (요청 보내기와 같은 모달 모양)
//  - 이름을 비워 두면 "새 프로젝트 1", "새 프로젝트 2" … 차례로
//  - 만들면 그 프로젝트로 바뀌고, 새 프로젝트라 시작하기부터 (data/sessionStore 의 createWorkspace)
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { isMock } from '@/api/config'
import { errorMessage } from '@/api/http'
import { hydrateAll } from '@/data/hydrate'
import { createServerProject } from '@/data/projectStore'
import { createWorkspace, nextProjectName } from '@/data/sessionStore'
import { FIELD_INPUT, FIELD_LABEL, RequestDialog } from '@/pages/request/requestParts'
import { GhostButton, PrimaryButton } from '@/ui'
import { useToast } from '@/ui/toast'

export function NewProjectDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated?: () => void }) {
  const id = useId()
  const navigate = useNavigate()
  const toast = useToast()
  const [name, setName] = useState('')
  const fallback = nextProjectName()
  const input = useRef<HTMLInputElement>(null)
  // 열리면 바로 이름 칸에 (닫기 버튼 대신)
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => input.current?.focus(), 0)
    return () => window.clearTimeout(t)
  }, [open])

  const change = (next: boolean) => {
    if (!next) setName('')
    onOpenChange(next)
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    let label: string
    if (isMock) label = createWorkspace(name).name
    else {
      // 서버: 원정대 만들기(POST /projects) → 서버가 그 원정대를 지금 원정대로 봐요 → 모두 다시 불러오기
      setBusy(true)
      setError('')
      try {
        label = (await createServerProject(name.trim() || fallback)).name
        await hydrateAll()
      } catch (err) {
        setError(errorMessage(err))
        setBusy(false)
        return
      }
      setBusy(false)
    }
    change(false)
    onCreated?.()
    navigate('/start')
    toast(`새 원정을 시작했어요 · ${label}`)
  }

  return (
    <RequestDialog open={open} onOpenChange={change} title="새 원정 시작" description="이름을 정하고 시작하기에서 기획안 · 일정 · 역할을 넣어요.">
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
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
        {error && (
          <p role="alert" className="text-xs font-medium text-blocked">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <GhostButton onClick={() => change(false)}>취소</GhostButton>
          <PrimaryButton type="submit" disabled={busy}>
            {busy ? '만드는 중…' : '만들기'}
          </PrimaryButton>
        </div>
      </form>
    </RequestDialog>
  )
}
