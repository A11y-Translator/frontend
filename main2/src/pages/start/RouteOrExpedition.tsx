// /start/route — 새 원정(아직 출발 전)이면 추천 루트, 출발한 원정이면 원정 진행(3D 진행도)
//  · 출발한 원정에서 "루트 수정"(?edit=1)을 누르면 추천 루트 화면에서 체크포인트를 고칠 수 있어요
import { useSearchParams } from 'react-router-dom'
import { isStarted, usePlan } from '@/data/planStore'
import { ExpeditionPage } from './ExpeditionPage'
import { RouteMapPage } from './RouteMapPage'

export function RouteOrExpedition() {
  const plan = usePlan()
  const [params] = useSearchParams()
  return isStarted(plan) && !params.has('edit') ? <ExpeditionPage /> : <RouteMapPage />
}
