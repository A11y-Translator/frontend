// 주소(URL) ↔ 화면 연결표. 피그마 "최종 3 · 다듬음" 의 프레임 이름을 옆에 적어 둡니다.
import { useState, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, useSearchParams } from 'react-router-dom'
import { isMock } from '@/api/config'
import { isStarted, projectHome, usePlan } from '@/data/planStore'
import { useSession } from '@/data/sessionStore'
import { AppLayout } from '@/layout/AppLayout'
import { LoginPage } from '@/pages/start/LoginPage'
import { InvitePage } from '@/pages/start/InvitePage'
import { StartPage } from '@/pages/start/StartPage'
import { RouteOrExpedition } from '@/pages/start/RouteOrExpedition'
import { MainBoardPage } from '@/pages/board/MainBoardPage'
import { RouteDetailPage } from '@/pages/board/RouteDetailPage'
import { MessagesPage } from '@/pages/me/MessagesPage'
import { MyTasksPage } from '@/pages/me/MyTasksPage'
import { FlowPage } from '@/pages/flow/FlowPage'
import { AllRoomPage } from '@/pages/rooms/AllRoomPage'
import { DesignRoomPage } from '@/pages/rooms/DesignRoomPage'
import { FrontRoomPage } from '@/pages/rooms/FrontRoomPage'
import { BackRoomPage } from '@/pages/rooms/BackRoomPage'
import { TeamRoomPage } from '@/pages/rooms/TeamRoomPage'
import { VersionComparePage } from '@/pages/compare/VersionComparePage'
import { VersionCompareSimplePage } from '@/pages/compare/VersionCompareSimplePage'
import { CompareStatesPage } from '@/pages/compare/CompareStatesPage'
import { RequestSendPage } from '@/pages/request/RequestSendPage'
import { RequestDetailPage } from '@/pages/request/RequestDetailPage'
import { RequestProgressPage } from '@/pages/request/RequestProgressPage'
import { RequestReviewPage } from '@/pages/request/RequestReviewPage'
import { A11yPage } from '@/pages/a11y/A11yPage'
import { ComingSoon } from '@/pages/misc/ComingSoonPage'
import { NotificationsPage } from '@/pages/notifications/NotificationsPage'

/* ───────── 로그인 확인 (data/sessionStore) ───────── */

/** 로그인해야 볼 수 있는 화면: 로그아웃 상태면(또는 로그아웃하는 순간) 로그인으로 */
function RequireAuth({ children }: { children: ReactNode }) {
  return useSession() ? children : <Navigate to="/login" replace />
}

/** 로그인 화면: 여기서 방금 로그인했으면 그 프로젝트의 첫 화면으로 (진행 중 = 메인보드 · 새 프로젝트 = 시작하기).
 *  서버 연결 후에는 이미 로그인한 채로 들어오면 메인보드로 보내고,
 *  목업 모드(로그인이 아직 서버에 안 붙음)에서는 저장된 로그인이 있어도 로그인 화면을 그대로 보여 줘요 — 첫 화면부터 보이게 */
function GuestOnly({ children }: { children: ReactNode }) {
  const session = useSession()
  const [initial] = useState(() => session)
  const [params] = useSearchParams()
  if (!session || (isMock && session === initial)) return children
  // 초대 링크에서 로그인하러 왔으면 그 초대 화면으로 돌아가요
  const invite = params.get('invite')
  return <Navigate to={invite ? `/invite/${encodeURIComponent(invite)}` : projectHome()} state={invite ? { fromLogin: true } : undefined} replace />
}

/** 시작하기(기획안 넣기)는 새 프로젝트에서만 — 이미 진행 중인 프로젝트면 그 프로젝트의 추천 루트로 */
function NewProjectOnly({ children }: { children: ReactNode }) {
  return isStarted(usePlan()) ? <Navigate to="/start/route" replace /> : children
}

/** 첫 주소(/): 목업 모드는 언제나 로그인(첫 화면)부터 · 서버 연결 후에는 로그인했으면 메인보드, 아니면 로그인 */
function Home() {
  const session = useSession()
  return <Navigate to={!isMock && session ? projectHome() : '/login'} replace />
}

export const router = createBrowserRouter([
  { path: '/', element: <Home /> },
  {
    // 로그인 전: 사이드바 없이 사진 + 로그인 패널만 (Figma 00 로그인 · warm)
    element: (
      <GuestOnly>
        <AppLayout bare />
      </GuestOnly>
    ),
    children: [{ path: '/login', element: <LoginPage /> }], // 시작하기/login
  },
  // 초대 링크: 로그인 전 · 후 모두 열 수 있어요 (사이드바 없이)
  { element: <AppLayout bare />, children: [{ path: '/invite/:token', element: <InvitePage /> }] }, // (디자인 없음) 초대 받기
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      {
        path: '/start',
        element: (
          <NewProjectOnly>
            <StartPage />
          </NewProjectOnly>
        ),
      }, // 시작하기/default — 새 프로젝트에서만
      { path: '/start/route', element: <RouteOrExpedition /> }, // 시작하기/map (추천 루트 · 3D 산) — 출발한 원정이면 원정 진행(3D 진행도)
      { path: '/board', element: <MainBoardPage /> }, // 01 메인 (+ Sheet · 2구간 할 일 추천)
      { path: '/flow', element: <FlowPage /> }, // 01-2 흐름 · 노드 보기 (흐름 전체 보기)
      { path: '/route', element: <RouteDetailPage /> }, // (예전 01-2) 원정대 흐름 · 산길 보기
      { path: '/rooms/all', element: <AllRoomPage /> }, // 11 전체 방
      { path: '/rooms/design', element: <DesignRoomPage /> }, // 03 디자인 방
      { path: '/rooms/front', element: <FrontRoomPage /> }, // 05 프론트 방 · GitHub 연결
      // 07 버전 비교 — 피그마는 프론트 방에 그렸지만 모든 방에 같은 화면이 있어요 (/rooms/<방>/compare)
      { path: '/rooms/:roomId/compare', element: <VersionComparePage /> },
      { path: '/rooms/:roomId/compare-simple', element: <VersionCompareSimplePage /> }, // 07-2 버전 비교 (심플)
      { path: '/rooms/back', element: <BackRoomPage /> }, // (디자인 없음 → 07-2 상태 화면 활용)
      { path: '/rooms/:roleId', element: <TeamRoomPage /> }, // (디자인 없음) 시작하기에서 추가한 역할의 방 — BE 방과 같은 틀
      // 사이드바 도구 › 버전 비교 · 상태 (Figma 최종 12 · 12-1 · 12-2) — 프론트 방 탭과 같은 화면을 도구에서도 열어요
      { path: '/tools/compare', element: <VersionComparePage /> },
      { path: '/tools/compare-simple', element: <VersionCompareSimplePage /> },
      { path: '/tools/compare/states', element: <CompareStatesPage /> },
      { path: '/requests/new', element: <RequestSendPage /> }, // 06 요청 보내기
      { path: '/requests/:id', element: <RequestDetailPage /> }, // 10 요청 상세 · 전체 흐름
      { path: '/requests/:id/progress', element: <RequestProgressPage /> }, // 08 진행 · 완료 알리기
      { path: '/requests/:id/review', element: <RequestReviewPage /> }, // 09 확인 · 수정 요청
      { path: '/me/tasks', element: <MyTasksPage /> }, // (디자인 없음) 내 메뉴 · 참여한 모든 원정의 내 일
      { path: '/messages', element: <MessagesPage /> }, // (디자인 없음) 내 메뉴 · 개인 메시지
      { path: '/notifications', element: <NotificationsPage /> }, // (디자인 없음) 알림 — 넘겨주기 카드 기록에서 만든 목록
      { path: '/a11y', element: <A11yPage /> }, // (디자인 없음) 전에 만든 A11y Translator(main1)를 끼워 넣어 연결
      { path: '*', element: <ComingSoon title="페이지를 찾을 수 없어요" note="주소를 다시 확인해 주세요." /> },
    ],
  },
])
