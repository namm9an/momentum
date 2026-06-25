import { apiClient } from '@/shared/lib/api'
import type { Epic } from '@/shared/types/models'

export interface CreateEpicData {
  name: string
  description?: string
  status?: string
  color?: string
  owner?: string | null
  target_date?: string | null
}

export interface UpdateEpicData extends Partial<CreateEpicData> {}

export async function listEpics(projectKey: string): Promise<Epic[]> {
  const res = await apiClient.get<Epic[]>(`/projects/${projectKey}/epics/`)
  return res.data
}

export async function createEpic(projectKey: string, data: CreateEpicData): Promise<Epic> {
  const res = await apiClient.post<Epic>(`/projects/${projectKey}/epics/`, data)
  return res.data
}

export async function updateEpic(projectKey: string, id: string, data: UpdateEpicData): Promise<Epic> {
  const res = await apiClient.patch<Epic>(`/projects/${projectKey}/epics/${id}/`, data)
  return res.data
}

export async function deleteEpic(projectKey: string, id: string): Promise<void> {
  await apiClient.delete(`/projects/${projectKey}/epics/${id}/`)
}
