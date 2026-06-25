import { apiClient } from '@/shared/lib/api'
import type { PaginatedResponse } from '@/shared/types/api'
import type { Project, ProjectMember } from '@/shared/types/models'

export interface CreateProjectData {
  name: string
  key: string
  description?: string
  icon?: string
  color?: string
  lead_id?: string
  start_date?: string | null
  target_date?: string | null
  status?: 'planning' | 'active' | 'completed'
}

export const projectApi = {
  list: async (): Promise<Project[]> => {
    const res = await apiClient.get<PaginatedResponse<Project>>('/projects/')
    return res.data.results
  },

  get: async (key: string): Promise<Project> => {
    const res = await apiClient.get<Project>(`/projects/${key}/`)
    return res.data
  },

  create: async (data: CreateProjectData): Promise<Project> => {
    const res = await apiClient.post<Project>('/projects/', data)
    return res.data
  },

  update: async (key: string, data: Partial<CreateProjectData>): Promise<Project> => {
    const res = await apiClient.patch<Project>(`/projects/${key}/`, data)
    return res.data
  },

  delete: async (key: string): Promise<void> => {
    await apiClient.delete(`/projects/${key}/`)
  },

  myMemberships: async (): Promise<Project[]> => {
    const res = await apiClient.get<Project[]>('/projects/my-memberships/')
    return res.data
  },

  listMembers: async (key: string): Promise<ProjectMember[]> => {
    const res = await apiClient.get<ProjectMember[]>(`/projects/${key}/members/`)
    return res.data
  },

  addMember: async (key: string, userId: string, role?: string): Promise<ProjectMember> => {
    const res = await apiClient.post<ProjectMember>(`/projects/${key}/members/`, { user_id: userId, role: role ?? 'member' })
    return res.data
  },

  removeMember: async (key: string, memberId: string): Promise<void> => {
    await apiClient.delete(`/projects/${key}/members/${memberId}/`)
  },
}
