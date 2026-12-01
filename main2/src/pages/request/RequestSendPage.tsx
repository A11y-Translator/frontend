// 피그마 "06 요청 보내기 · 내추럴" — 방 화면 위에 "요청하기" 모달이 열린 상태.
//   /requests/new?room=front|design|back   요청하는(받는) 역할 = 그 방. 기본은 프론트 방 (피그마가 프론트 방 위에 그려져 있음)
//                &to=design|front|back     "누구에게"를 미리 고를 역할 (다른 역할의 방에서 "○○에 요청 보내기"로 들어온 경우)
//                &on=design|front|back     모달 뒤에 보일 방 (없으면 room 과 같음) — 보던 방 위에서 그대로 요청
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ROLE, type RoleId } from '@/data/mock'
import { createRequest } from '@/data/requestStore'
import { BackRoomPage } from '@/pages/rooms/BackRoomPage'
import { DesignRoomPage } from '@/pages/rooms/DesignRoomPage'
import { FrontRoomPage } from '@/pages/rooms/FrontRoomPage'
import { useToast } from '@/ui/toast'
import { RequestSendDialog, type SentRequest } from './RequestSendDialog'
import { requestPath } from './requestData'

const asRole = (v: string | null): RoleId | null => (v === 'design' || v === 'front' || v === 'back' ? v : null)
const ROOM_PAGE = { design: DesignRoomPage, front: FrontRoomPage, back: BackRoomPage } as const

export function RequestSendPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const from: RoleId = asRole(params.get('room')) ?? 'front'
  const to = asRole(params.get('to'))
  const on: RoleId = asRole(params.get('on')) ?? from
  const Room = ROOM_PAGE[on]

  // 닫기 · 취소 → 보던 방으로
  const close = (open: boolean) => {
    if (!open) navigate(ROLE[on].path)
  }

  // 보낸 뒤 → 카드를 만들고 그 요청 상세로. 요청한 역할(from)이 받는 쪽, 고른 역할이 만들어 보내는 쪽 (기획안 §8-2)
  const sent = (request: SentRequest) => {
    const card = createRequest({ title: request.need, fromRole: request.to, toRole: from, due: request.due, description: request.desc, links: request.links })
    toast(`${ROLE[request.to].label} 방에 요청을 보냈어요 · ${request.due}까지`)
    navigate(requestPath(card.id))
  }

  return (
    <>
      <Room />
      {/* key: 방 · 받는 역할이 바뀌면 입력값을 새로 시작 */}
      <RequestSendDialog key={`${from}-${to ?? ''}`} open onOpenChange={close} from={from} defaultTo={to ?? undefined} onSent={sent} />
    </>
  )
}
