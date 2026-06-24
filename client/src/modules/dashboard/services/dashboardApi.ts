import { apiClient } from '@/shared/lib/api'
import type { Activity, ProjectHealthRow } from '@/shared/types/models'

export interface DashboardStats {
  issue_counts_by_status:   Record<string, number>
  issue_counts_by_priority: Record<string, number>
  open_issues:              number
  overdue_count:            number
  recent_activity:          Activity[]
  team_health:              ProjectHealthRow[]
  team_members:             { name: string; email: string; avatar_url?: string }[]
  daily_created:            { day: string; count: number }[]
  weekly_velocity:          { week: string; done: number; stopped: number }[]
}

export const dashboardApi = {
  getStats(_workspaceSlug: string, projectKey?: string): Promise<DashboardStats> {
    const params: Record<string, string> = projectKey
      ? { project_key: projectKey }
      : { personal: 'true' }
    return apiClient
      .get<DashboardStats>('/analytics/dashboard/', { params })
      .then((r) => r.data)
  },
}
