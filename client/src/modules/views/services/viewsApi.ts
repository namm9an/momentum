import { apiClient } from '@/shared/lib/api'

export type FilterSpec =
  | string[]
  | { op: 'in'; values: string[] }
  | { op: 'is_empty' }
  | { op: 'is_not_empty' }

export interface ViewFilters {
  status?: FilterSpec
  priority?: FilterSpec
  assignee?: FilterSpec
  label?: FilterSpec
  has_cycle?: boolean
  is_triage?: boolean
}

export interface SavedView {
  id: string
  name: string
  description?: string
  filters: ViewFilters
  is_shared: boolean
  is_starred: boolean
  icon: string
  group_by: string
  sort_by: string
  project_id: string | null
  project_key: string | null
  project_name: string | null
  created_by: string
  created_by_name: string
  issue_count: number
  created_at: string
  updated_at: string
}

export interface CreateViewData {
  name: string
  description?: string
  filters: ViewFilters
  is_shared?: boolean
  icon?: string
  group_by?: string
  sort_by?: string
  project_id?: string | null
}

export const viewsApi = {
  list: (slug: string) =>
    apiClient.get<SavedView[]>(`/workspaces/${slug}/views/`).then((r) => r.data),

  get: (slug: string, id: string) =>
    apiClient.get<SavedView>(`/workspaces/${slug}/views/${id}/`).then((r) => r.data),

  create: (slug: string, data: CreateViewData) =>
    apiClient.post<SavedView>(`/workspaces/${slug}/views/`, data).then((r) => r.data),

  update: (slug: string, id: string, data: Partial<CreateViewData>) =>
    apiClient.patch<SavedView>(`/workspaces/${slug}/views/${id}/`, data).then((r) => r.data),

  delete: (slug: string, id: string) =>
    apiClient.delete(`/workspaces/${slug}/views/${id}/`),

  star: (slug: string, id: string) =>
    apiClient.post(`/workspaces/${slug}/views/${id}/star/`).then((r) => r.data),

  unstar: (slug: string, id: string) =>
    apiClient.post(`/workspaces/${slug}/views/${id}/unstar/`).then((r) => r.data),

  getIssues: (slug: string, viewId: string) =>
    apiClient.get(`/workspaces/${slug}/views/${viewId}/issues/`).then((r) => r.data),

  getIssuesWithEphemeral: (slug: string, viewId: string, extraFilters: Partial<ViewFilters>) => {
    const encoded = encodeURIComponent(JSON.stringify(extraFilters))
    return apiClient
      .get(`/workspaces/${slug}/views/${viewId}/issues/?extra_filters=${encoded}`)
      .then((r) => r.data)
  },
}
