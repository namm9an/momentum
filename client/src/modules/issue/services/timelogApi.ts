import { apiClient } from '@/shared/lib/api'

export interface TimeLog {
  id: string
  hours: number
  logged_date: string
  note: string
  user: string
  user_name: string
  user_email: string
  created_at: string
}

export interface CreateTimeLogData {
  hours: number
  logged_date: string
  note?: string
}

export const timelogApi = {
  list: (projectKey: string, identifier: string) =>
    apiClient.get<TimeLog[]>(`/projects/${projectKey}/issues/${identifier}/timelogs/`).then(r => r.data),
  create: (projectKey: string, identifier: string, data: CreateTimeLogData) =>
    apiClient.post<TimeLog>(`/projects/${projectKey}/issues/${identifier}/timelogs/`, data).then(r => r.data),
  delete: (projectKey: string, identifier: string, id: string) =>
    apiClient.delete(`/projects/${projectKey}/issues/${identifier}/timelogs/${id}/`),
}
