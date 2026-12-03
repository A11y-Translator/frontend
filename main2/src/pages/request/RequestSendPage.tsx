// 피그마 "06 요청 보내기 · 내추럴" — 방 화면 위에 "요청하기" 모달이 열린 상태.
//   /requests/new?room=front|design|back   요청하는(받는) 역할 = 그 방. 기본은 프론트 방 (피그마가 프론트 방 위에 그려져 있음)
//                &to=design|front|back     "누구에게"를 미리 고를 역할 (다른 역할의 방에서 "○○에 요청 보내기"로 들어온 경우)
//                &on=design|front|back     모달 뒤에 보일 방 (없으면 room 과 같음) — 보던 방 위에서 그대로 요청
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createRequest } from '@/data/requestStore'
import { BackRoomPage } from '@/pages/rooms/BackRoomPage'
import { TeamRoomPage } from '@/pages/rooms/TeamRoomPage'
import { DesignRoomPage } from '@/pages/rooms/DesignRoomPage'
import { FrontRoomPage } from '@/pages/rooms/FrontRoomPage'
import { useBack } from '@/layout/back'
import { useToast } from '@/ui/toast'
import { RequestSendDialog, type SentRequest } from './RequestSendDialog'
import { requestPath } from './requestData'
import { roleInfo, teamRoles, type TeamRoleId } from '@/data/roles'

// 기본 역할이든 시작하기에서 추가한 역할이든 이 프로젝트에 있는 역할이면 받아요
const asRole = (v: string | null): TeamRoleId | null => (v && teamRoles().some((r) => r.id === v) ? v : null)
const ROOM_PAGE = { design: DesignRoomPage, front: FrontRoomPage, back: BackRoomPage } as const

export function RequestSendPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const from: TeamRoleId = asRole(params.get('room')) ?? 'front'
  const to = asRole(params.get('to'))
  const on: TeamRoleId = asRole(params.get('on')) ?? from
  // 추가한 역할의 방은 같은 틀(TeamRoomPage)
  const Room = on in ROOM_PAGE ? ROOM_PAGE[on as keyof typeof ROOM_PAGE] : null

  // 닫기 · 취소 → 바로 전 화면으로 (주소로 바로 열었으면 보던 방)
  const back = useBack(roleInfo(on).path)
  const close = (open: boolean) => {
    if (!open) back.go()
  }

  // 보낸 뒤 → 카드를 만들고 그 요청 상세로. 요청한 역할(from)이 받는 쪽, 고른 역할이 만들어 보내는 쪽 (기획안 §8-2)
  const sent = (request: SentRequest) => {
    const card = createRequest({ title: request.need, fromRole: request.to, toRole: from, due: request.due, description: request.desc, links: request.links })
    toast(`${roleInfo(request.to).label} 방에 요청을 보냈어요 · ${request.due}까지`)
    navigate(requestPath(card.id), { replace: true })
  }

  return (
    <>
      {Room ? <Room /> : <TeamRoomPage roleId={on} />}
      {/* key: 방 · 받는 역할이 바뀌면 입력값을 새로 시작 */}
      <RequestSendDialog key={`${from}-${to ?? ''}`} open onOpenChange={close} from={from} defaultTo={to ?? undefined} onSent={sent} />
    </>
  )
}
