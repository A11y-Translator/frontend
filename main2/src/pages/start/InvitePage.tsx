// 초대 링크를 연 화면 (/invite/<토큰>) — 백엔드 GET /invitations/:token · POST /invitations/:token/accept
//  - 로그인 안 했으면 바로 로그인 · 회원가입 화면으로 (/login?invite=<토큰> — 거기 위에 어떤 초대인지 보여요)
//    → 로그인(또는 가입)하면 이 화면으로 돌아와 바로 참여해요
//  - 이미 로그인했으면 어느 원정대 · 누가 · 어떤 역할로 초대했는지 보고 "참여하기"
//  - 참여하면 서버가 그 원정대를 "지금 원정대"로 보니, 모든 값을 다시 불러오고 그 원정대의 첫 화면으로
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '@/api'
import { errorMessage } from '@/api/http'
import type { InvitationPreview } from '@/api/types'
import { hydrateAll } from '@/data/hydrate'
import { projectHome } from '@/data/planStore'
import { useSession } from '@/data/sessionStore'
import logo from '@/assets/logo-oreum-ink.svg'
import { PrimaryButton } from '@/ui'
import { useToast } from '@/ui/toast'

const STATUS_TEXT: Record<InvitationPreview['status'], string> = {
  pending: '',
  accepted: '이미 누군가 이 초대로 참여했어요.',
  revoked: '리더가 취소한 초대예요.',
  expired: '기한이 지난 초대예요. 리더에게 새 링크를 부탁해 주세요.',
}

export function InvitePage() {
  const { token = '' } = useParams()
  const session = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [preview, setPreview] = useState<InvitationPreview | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // 방금 이 초대를 받으려고 로그인 · 가입하고 돌아왔으면 한 번 더 누르지 않게 바로 참여
  const fromLogin = (useLocation().state as { fromLogin?: boolean } | null)?.fromLogin === true
  const [autoTried, setAutoTried] = useState(false)

  useEffect(() => {
    if (!session) return
    let alive = true
    api.invitations.preview(token).then(
      (p) => alive && setPreview(p),
      (e: unknown) => alive && setError(errorMessage(e)),
    )
    return () => {
      alive = false
    }
  }, [token, session])

  const accept = async () => {
    setBusy(true)
    try {
      const res = await api.invitations.accept(token)
      await hydrateAll()
      toast(`${res.project.name} 원정대에 참여했어요`)
      navigate(projectHome(), { replace: true })
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const closed = preview && preview.status !== 'pending'

  useEffect(() => {
    if (!fromLogin || autoTried || !session || preview?.status !== 'pending') return
    setAutoTried(true)
    void accept()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 돌아온 뒤 한 번만
  }, [fromLogin, autoTried, session, preview])

  // 로그인 전이면 로그인 · 회원가입부터
  if (!session) return <Navigate to={`/login?invite=${encodeURIComponent(token)}`} replace />

  return (
    <div className="flex min-h-full w-full items-center justify-center p-4">
      <section aria-labelledby="invite-title" className="flex w-full max-w-[420px] flex-col items-center gap-5 rounded-[28px] border border-line bg-surface px-6 py-9 text-center">
        <img src={logo} alt="" width={30} height={34} />
        {error ? (
          <>
            <h1 id="invite-title" className="text-xl font-bold text-ink">
              초대를 열 수 없어요
            </h1>
            <p role="alert" className="text-sm text-muted">
              {error}
            </p>
          </>
        ) : !preview ? (
          <p role="status" className="text-sm text-muted">
            초대를 확인하는 중…
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-muted">{preview.invitedBy.name}님이 초대했어요</p>
              <h1 id="invite-title" className="text-[22px] leading-tight font-bold text-ink">
                {preview.project.name} 원정대
              </h1>
              {preview.roles.length > 0 && <p className="text-sm text-ink">역할 · {preview.roles.map((r) => r.label).join(', ')}</p>}
              {preview.email && <p className="text-xs text-muted">{preview.email} 계정으로만 참여할 수 있어요</p>}
            </div>
            {closed ? (
              <p className="rounded-xl bg-fill px-4 py-3 text-sm text-ink">{STATUS_TEXT[preview.status]}</p>
            ) : session ? (
              <PrimaryButton className="w-full" disabled={busy} onClick={() => void accept()}>
                {busy ? '참여하는 중…' : `${session.user.name}(으)로 참여하기`}
              </PrimaryButton>
            ) : (
              <Link
                to={`/login?invite=${encodeURIComponent(token)}`}
                className="inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3.5 text-[15px] font-semibold text-on-primary hover:brightness-125"
              >
                로그인하고 참여하기
              </Link>
            )}
          </>
        )}
        {session && (
          <Link to={projectHome()} className="text-xs text-muted hover:text-ink hover:underline">
            내 원정으로 돌아가기
          </Link>
        )}
      </section>
    </div>
  )
}
