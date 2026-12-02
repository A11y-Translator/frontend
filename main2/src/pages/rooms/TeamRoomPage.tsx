// 추가한 역할의 방 (기획 · QA …) — 피그마에 따로 그린 화면이 없어, 디자인이 없는 BE 방과 같은 틀로 보여 줘요.
//  - 주소: /rooms/<역할 id> (기본 역할 디자인 · FE · BE 는 각자 피그마 방 화면)
//  - 대화 + 오른쪽 "현재 흐름"(이 역할이 넘겨줄 것 / 받을 것)
//  - 내 역할이 아니면 대화 대신 "○○에 요청 보내기" (다른 방과 같은 규칙 — RoomFeed 의 room)
import { useRef } from 'react'
import { useParams } from 'react-router-dom'
import { useTeamRoles } from '@/data/roles'
import { ComingSoon } from '@/pages/misc/ComingSoonPage'
import { REQUEST_ENTRY, RoomFeed, RoomShell, useRequestHref } from './RoomShell'
import { Link } from 'react-router-dom'
import { FlowGroup, SidePanel } from './RoomSidePanel'
import { EmptyState } from './RoomStates'
import type { FeedItem } from './roomData'
import { useRoomFeed } from './useRoomFeed'
import { useRoomFlows } from './roomFlows'
import { usePlan } from '@/data/planStore'

// 예시 대화가 없는 방 (보낸 메시지와 넘겨주기 이벤트만 쌓임)
const NO_ITEMS: FeedItem[] = []

/** roleId 를 주면 그 방 (요청 진행 모달 뒤에 깔 때), 아니면 주소의 :roleId */
export function TeamRoomPage({ roleId }: { roleId?: string }) {
  const params = useParams()
  const id = roleId ?? params.roleId ?? ''
  const role = useTeamRoles().find((r) => r.id === id)
  if (!role) return <ComingSoon title="방을 찾을 수 없어요" note="이 프로젝트에 없는 역할이에요. 시작하기에서 역할을 확인해 주세요." />
  return <TeamRoom key={role.id} id={role.id} label={role.label} color={role.color} />
}

function TeamRoom({ id, label, color }: { id: string; label: string; color: string }) {
  const feed = useRoomFeed(NO_ITEMS, id)
  const flows = useRoomFlows(id)
  const people = usePlan().roles.find((r) => r.id === id)?.people ?? 0
  const requestHref = useRequestHref(id)
  const input = useRef<HTMLInputElement>(null)

  return (
    <RoomShell
      room={id}
      title={label}
      count={`${people}명`}
      icon={<span aria-hidden className="size-[7px] shrink-0 rounded-full" style={{ background: color }} />}
      headerExtra={
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Link to={requestHref} className={REQUEST_ENTRY}>
            요청 보내기
          </Link>
        </div>
      }
      feed={
        <RoomFeed label={`${label} 방 대화`} room={id} items={feed.items} live={feed.live} composer={{ placeholder: '메시지 입력', onSend: (text) => feed.send(text), inputRef: input }}>
          {feed.items.length === 0 ? (
            <EmptyState bare title="아직 메시지가 없어요" lines={[`${label} 방에 첫 메시지를 남겨 보세요.`]} actionLabel="메시지 남기기" onAction={() => input.current?.focus()} />
          ) : undefined}
        </RoomFeed>
      }
      side={
        <SidePanel title="현재 흐름">
          {flows.map((group) => (
            <FlowGroup key={group.title} group={group} />
          ))}
        </SidePanel>
      }
    />
  )
}
