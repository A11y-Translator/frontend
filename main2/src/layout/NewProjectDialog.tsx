// "프로젝트 추가하기" → 새 프로젝트 이름 정하기 (요청 보내기와 같은 모달 모양)
//  - 이름을 비워 두면 "새 프로젝트 1", "새 프로젝트 2" … 차례로
//  - 만들면 그 프로젝트로 바뀌고, 새 프로젝트라 시작하기부터 (data/sessionStore 의 createWorkspace)
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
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
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const space = createWorkspace(name)
    change(false)
    onCreated?.()
    navigate('/start')
    toast(`새 원정을 시작했어요 · ${space.name}`)
  }

  return (
    <RequestDialog open={open} onOpenChange={change} title="새 원정 시작" description="이름을 정하고 시작하기에서 기획안 · 일정 · 역할을 넣어요.">
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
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
        <div className="flex justify-end gap-2">
          <GhostButton onClick={() => change(false)}>취소</GhostButton>
          <PrimaryButton type="submit">만들기</PrimaryButton>
        </div>
      </form>
    </RequestDialog>
  )
}
