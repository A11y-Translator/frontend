// 구글로 로그인하기 버튼
//  - 목업 모드: 피그마 모양 버튼 → 예시 사용자로 바로 들어가요
//  - 서버 모드 + VITE_GOOGLE_CLIENT_ID: 구글 공식 버튼(Google Identity Services)을 그 자리에 그려요.
//      누르면 구글 창 → 구글이 ID 토큰(credential)을 줌 → onCredential → 백엔드 POST /auth/google 이 확인하고 { token, user }
//      (백엔드는 ID 토큰을 받아요. 구글 정책상 ID 토큰은 구글 공식 버튼 · One Tap 으로만 받을 수 있어서 버튼 모양은 구글 것)
//  - 서버 모드인데 클라이언트 ID 가 없으면: 피그마 버튼을 두고, 누르면 설정 안내 문구
import { useEffect, useRef, useState } from 'react'
import { GOOGLE_CLIENT_ID, isMock } from '@/api/config'
import google from '@/assets/google.svg'
import googleMask from '@/assets/google-mask.svg'

const GSI_SRC = 'https://accounts.google.com/gsi/client'

interface GsiId {
  initialize(config: { client_id: string; callback: (res: { credential?: string }) => void; ux_mode?: 'popup'; use_fedcm_for_button?: boolean }): void
  renderButton(el: HTMLElement, options: Record<string, unknown>): void
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GsiId } }
  }
}

let loading: Promise<GsiId> | null = null
/** 구글 스크립트를 한 번만 불러와요 */
function loadGsi(): Promise<GsiId> {
  loading ??= new Promise<GsiId>((resolve, reject) => {
    const done = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('구글 로그인을 불러오지 못했어요')))
    if (window.google?.accounts?.id) return done()
    const s = document.createElement('script')
    s.src = GSI_SRC
    s.async = true
    s.onload = done
    s.onerror = () => {
      loading = null
      reject(new Error('구글 로그인을 불러오지 못했어요. 인터넷 연결을 확인해 주세요'))
    }
    document.head.appendChild(s)
  })
  return loading
}

const FIGMA_BTN =
  'mt-[11px] flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface text-[15px] font-medium tracking-[-0.006em] text-ink hover:bg-fill-2 disabled:opacity-60 @4xl:h-[34px] @4xl:text-xs'

interface Props {
  disabled?: boolean
  /** 목업: credential 없이 · 서버: 구글이 준 ID 토큰 */
  onCredential: (credential?: string) => void
  /** 설정이 없거나 스크립트를 못 불러왔을 때 */
  onError: (message: string) => void
}

export function GoogleButton({ disabled, onCredential, onError }: Props) {
  const official = !isMock && GOOGLE_CLIENT_ID !== ''
  const boxRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  // 콜백은 늘 최신 것으로 (구글 initialize 는 한 번만)
  const cb = useRef(onCredential)
  const err = useRef(onError)
  useEffect(() => {
    cb.current = onCredential
    err.current = onError
  })

  useEffect(() => {
    if (!official) return
    let alive = true
    let ro: ResizeObserver | null = null
    loadGsi().then(
      (gsi) => {
        const box = boxRef.current
        if (!alive || !box) return
        gsi.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: 'popup',
          callback: (res) => (res.credential ? cb.current(res.credential) : err.current('구글 로그인이 취소됐어요')),
        })
        // 공식 버튼: 입력칸과 같은 폭으로 (구글은 200~400px). 화면 폭이 바뀌어 칸 폭이 달라지면 다시 그려요
        let drawn = 0
        const draw = () => {
          const w = Math.round(Math.min(400, Math.max(200, box.clientWidth)))
          if (!w || w === drawn) return
          drawn = w
          box.replaceChildren()
          gsi.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', locale: 'ko', logo_alignment: 'center', width: w })
        }
        draw()
        let timer = 0
        ro = new ResizeObserver(() => {
          window.clearTimeout(timer)
          timer = window.setTimeout(draw, 150)
        })
        ro.observe(box)
        setReady(true)
      },
      (e: unknown) => alive && err.current(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      alive = false
      ro?.disconnect()
    }
  }, [official])

  if (official)
    return (
      <div className={`mt-[11px] flex min-h-10 w-full justify-center ${disabled ? 'pointer-events-none opacity-60' : ''}`}>
        <div ref={boxRef} className="w-full max-w-[400px] [&>div]:mx-auto" />
        {!ready && <span className="sr-only">구글 로그인 버튼을 불러오는 중</span>}
      </div>
    )

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => (isMock ? onCredential() : onError('구글 로그인이 아직 설정되지 않았어요 (VITE_GOOGLE_CLIENT_ID). 이메일로 로그인해 주세요'))}
      className={FIGMA_BTN}
    >
      {/* 구글 로고: 피그마와 같이 마스크(글자 G 모양) 안에 색 그림을 넣음 */}
      <span
        aria-hidden
        className="block h-[20.37px] w-[19.96px] shrink-0"
        style={{ maskImage: `url("${googleMask}")`, WebkitMaskImage: `url("${googleMask}")`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%' }}
      >
        <img src={google} alt="" className="block size-full" />
      </span>
      구글로 로그인하기
    </button>
  )
}
