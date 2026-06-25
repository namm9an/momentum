import { apiClient } from '@/shared/lib/api'

export interface BurndownPoint {
  date: string
  total_points: number
  completed_points: number
  remaining_points: number
  ideal_remaining: number
}

export interface VelocityPoint {
  cycle_id: string
  cycle_name: string
  start_date: string | null
  end_date: string | null
  completed_points: number
  total_points: number
  completed_issues: number
  total_issues: number
  stopped_issues?: number
}

export interface FlowDataPoint {
  date: string
  state_name: string
  count: number
}

export async function getBurndown(projectKey: string, cycleId: string): Promise<BurndownPoint[]> {
  const res = await apiClient.get<BurndownPoint[]>(`/projects/${projectKey}/cycles/${cycleId}/burndown/`)
  return res.data
}

export async function getVelocity(projectKey: string): Promise<VelocityPoint[]> {
  const res = await apiClient.get<VelocityPoint[]>(`/projects/${projectKey}/cycles/velocity/`)
  return res.data
}

export const getFlow = (projectKey: string) =>
  apiClient.get<FlowDataPoint[]>(`/projects/${projectKey}/flow/`).then(r => r.data)
