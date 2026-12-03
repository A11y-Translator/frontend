// 전체 주소 목록. 웹 화면은 WebLayout(네비) 안에, 로그인·확장 데모는 바깥에 둡니다.
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { WebLayout } from '@/web/layout/WebLayout'
import LoginPage from '@/web/pages/auth/LoginPage'
import ProjectHomePage from '@/web/pages/home/ProjectHomePage'
import ProjectEmptyPage from '@/web/pages/home/ProjectEmptyPage'
import ProjectListPage from '@/web/pages/projects/ProjectListPage'
import InspectionResultPage from '@/web/pages/inspection/InspectionResultPage'
import IssueDetailPage from '@/web/pages/issue/IssueDetailPage'
import EmbedInspectPage from '@/web/pages/inspection/EmbedInspectPage'
import TodoPage from '@/web/pages/todo/TodoPage'
import VersionReportPage from '@/web/pages/report/VersionReportPage'
import TeamMembersPage from '@/web/pages/members/TeamMembersPage'
import SettingsPage from '@/web/pages/settings/SettingsPage'
import ExtensionDemoPage from '@/extension/demo/ExtensionDemoPage'
import PopupPreviewPage from '@/extension/demo/PopupPreviewPage'
import PanelApp from '@/extension/PanelApp'
import { DemoIndex } from './DemoIndex'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <WebLayout />,
    children: [
      { path: '/', element: <ProjectHomePage /> },
      { path: '/projects', element: <ProjectListPage /> },
      { path: '/projects/new', element: <ProjectEmptyPage /> },
      { path: '/projects/:projectId/inspection', element: <InspectionResultPage /> },
      // Oreum 안에서만: 프로젝트 검사 주소로 실제 검사 → 결과 화면으로 (pages/inspection/EmbedInspectPage.tsx)
      { path: '/embed/inspect', element: <EmbedInspectPage /> },
      { path: '/issues/:issueId', element: <IssueDetailPage /> },
      { path: '/todo', element: <Navigate to="/todo/mine" replace /> },
      { path: '/todo/:tab', element: <TodoPage /> },
      { path: '/report', element: <VersionReportPage /> },
      { path: '/members', element: <TeamMembersPage /> },
      { path: '/settings', element: <SettingsPage /> },
    ],
  },
  // ① 크롬 확장: 가짜 브라우저 + 사이트 + 사이드 패널 데모
  { path: '/extension', element: <ExtensionDemoPage /> },
  { path: '/extension/popup', element: <PopupPreviewPage /> },
  // 실제 사이드 패널이 보여줄 화면만 단독으로 (나중에 확장 sidepanel.html 이 이걸 렌더)
  {
    path: '/extension/panel',
    // 실제 크롬 사이드 패널 크기(폭 360px, 창 높이)로 가운데에 표시
    element: (
      <div className="flex h-screen justify-center bg-[#dfe1e5]">
        <div className="h-full w-[360px] border-x border-[#ccc] bg-white">
          <PanelApp />
        </div>
      </div>
    ),
  },
  // 화면 목록 (개발·시연용)
  { path: '/demo', element: <DemoIndex /> },
], {
  // 오름 배포 안에서는 /a11y-app/ 아래에서 열려요 (main2/scripts/build-a11y.mjs). 혼자 열 때는 맨 앞(/)
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
})
