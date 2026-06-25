import { apiClient } from '@/shared/lib/api'

export interface Initiative {
  id: string
  name: string
  description: string
  start_date: string | null
  end_date: string | null
  status: 'planning' | 'active' | 'completed'
  color: string
  epic_count: number
  created_at: string
}

export interface CreateInitiativeData {
  name: string
  description?: string
  start_date?: string | null
  end_date?: string | null
  status?: 'planning' | 'active' | 'completed'
  color?: string
}

export const roadmapApi = {
  listInitiatives: (slug: string) =>
    apiClient.get<Initiative[]>(`/workspaces/${slug}/initiatives/`).then(r => r.data),
  createInitiative: (slug: string, data: CreateInitiativeData) =>
    apiClient.post<Initiative>(`/workspaces/${slug}/initiatives/`, data).then(r => r.data),
  updateInitiative: (slug: string, id: string, data: Partial<CreateInitiativeData>) =>
    apiClient.patch<Initiative>(`/workspaces/${slug}/initiatives/${id}/`, data).then(r => r.data),
  deleteInitiative: (slug: string, id: string) =>
    apiClient.delete(`/workspaces/${slug}/initiatives/${id}/`),
}
