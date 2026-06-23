import { apiClient } from '@/shared/lib/api'
import type { PaginatedResponse } from '@/shared/types/api'
import type { Activity, Attachment, Comment, Issue, Label } from '@/shared/types/models'

export interface IssueFilters {
  status?: string
  priority?: string
  assignee_id?: string
  label?: string
  search?: string
  ordering?: string
  cycle?: string
  epic?: string
  is_triage?: boolean
  triage_queue?: boolean
}

export interface CreateIssueData {
  title: string
  description?: string
  workflow_state_id?: string
  epic_id?: string | null
  priority?: string
  assignee_id?: string | null
  label_ids?: string[]
  start_date?: string
  due_date?: string
  estimate?: number
  parent_id?: string | null
  cycle_id?: string | null
}

export interface UpdateIssueData {
  title?: string
  description?: string
  workflow_state_id?: string | null
  priority?: string
  assignee_id?: string | null
  epic_id?: string | null
  label_ids?: string[]
  start_date?: string | null
  due_date?: string | null
  estimate?: number | null
  cycle_id?: string | null
}

export interface MoveIssueData {
  workflow_state_id: string
  position: string
}

export const issueApi = {
  list: async (projectKey: string, filters: IssueFilters = {}): Promise<Issue[]> => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== undefined && v !== ''),
    )
    const res = await apiClient.get<PaginatedResponse<Issue>>(
      `/projects/${projectKey}/issues/`,
      { params },
    )
    return res.data.results
  },

  get: async (projectKey: string, identifier: string): Promise<Issue> => {
    const res = await apiClient.get<Issue>(`/projects/${projectKey}/issues/${identifier}/`)
    return res.data
  },

  create: async (projectKey: string, data: CreateIssueData): Promise<Issue> => {
    const res = await apiClient.post<Issue>(`/projects/${projectKey}/issues/`, data)
    return res.data
  },

  update: async (projectKey: string, identifier: string, data: UpdateIssueData): Promise<Issue> => {
    const res = await apiClient.patch<Issue>(`/projects/${projectKey}/issues/${identifier}/`, data)
    return res.data
  },

  delete: async (projectKey: string, identifier: string): Promise<void> => {
    await apiClient.delete(`/projects/${projectKey}/issues/${identifier}/`)
  },

  move: async (projectKey: string, identifier: string, data: MoveIssueData): Promise<Issue> => {
    const res = await apiClient.post<Issue>(
      `/projects/${projectKey}/issues/${identifier}/move/`,
      data,
    )
    return res.data
  },

  quickStatus: async (projectKey: string, identifier: string, issueStatus: string): Promise<Issue> => {
    const res = await apiClient.post<Issue>(
      `/projects/${projectKey}/issues/${identifier}/quick-status/`,
      { status: issueStatus },
    )
    return res.data
  },

  listComments: async (projectKey: string, identifier: string): Promise<Comment[]> => {
    const res = await apiClient.get<Comment[]>(
      `/projects/${projectKey}/issues/${identifier}/comments/`,
    )
    return res.data
  },

  addComment: async (projectKey: string, identifier: string, body: string): Promise<Comment> => {
    const res = await apiClient.post<Comment>(
      `/projects/${projectKey}/issues/${identifier}/comments/`,
      { body },
    )
    return res.data
  },

  updateComment: async (_projectKey: string, _identifier: string, commentId: string, body: string): Promise<Comment> => {
    const res = await apiClient.patch<Comment>(`/comments/${commentId}/`, { body })
    return res.data
  },

  deleteComment: async (_projectKey: string, _identifier: string, commentId: string): Promise<void> => {
    await apiClient.delete(`/comments/${commentId}/`)
  },

  listActivity: async (projectKey: string, identifier: string): Promise<Activity[]> => {
    const res = await apiClient.get<Activity[]>(
      `/projects/${projectKey}/issues/${identifier}/activity/`,
    )
    return res.data
  },

  myIssues: async (filters: IssueFilters = {}): Promise<Issue[]> => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== undefined && v !== ''),
    )
    const res = await apiClient.get<PaginatedResponse<Issue>>('/me/issues/', { params })
    return res.data.results
  },

  bulkUpdate: async (identifiers: string[], changes: Record<string, unknown>): Promise<Issue[]> => {
    const res = await apiClient.post<Issue[]>('/issues/bulk-update/', { identifiers, changes })
    return res.data
  },

  bulkMoveNextSprint: async (identifiers: string[]): Promise<{ updated: Issue[]; skipped: string[] }> => {
    const res = await apiClient.post<{ updated: Issue[]; skipped: string[] }>(
      '/issues/bulk-move-next-sprint/',
      { identifiers },
    )
    return res.data
  },

  search: async (q: string): Promise<Issue[]> => {
    const res = await apiClient.get<PaginatedResponse<Issue>>('/search/', { params: { q } })
    return res.data.results
  },

  listLabels: async (): Promise<Label[]> => {
    const res = await apiClient.get<PaginatedResponse<Label>>('/labels/')
    return res.data.results
  },

  createLabel: async (data: { name: string; color: string }): Promise<Label> => {
    const res = await apiClient.post<Label>('/labels/', data)
    return res.data
  },

  uploadAttachment: async (projectKey: string, identifier: string, file: File): Promise<Attachment> => {
    const form = new FormData()
    form.append('file', file)
    const res = await apiClient.post<Attachment>(
      `/projects/${projectKey}/issues/${identifier}/attachments/`,
      form,
      { headers: { 'Content-Type': undefined } },
    )
    return res.data
  },

  deleteAttachment: async (projectKey: string, identifier: string, id: string): Promise<void> => {
    await apiClient.delete(`/projects/${projectKey}/issues/${identifier}/attachments/${id}/`)
  },
}
