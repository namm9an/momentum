import { apiClient } from '@/shared/lib/api'
import type { WorkflowState } from '@/shared/types/models'

export interface CreateWorkflowStateData {
  name: string
  color: string
  type: string
}

export interface UpdateWorkflowStateData {
  name?: string
  color?: string
  type?: string
  position?: number
}

export const workflowStateApi = {
  list: async (projectKey: string): Promise<WorkflowState[]> => {
    const res = await apiClient.get<WorkflowState[]>(`/projects/${projectKey}/workflow-states/`)
    return res.data
  },

  create: async (projectKey: string, data: CreateWorkflowStateData): Promise<WorkflowState> => {
    const res = await apiClient.post<WorkflowState>(`/projects/${projectKey}/workflow-states/`, data)
    return res.data
  },

  update: async (projectKey: string, id: string, data: UpdateWorkflowStateData): Promise<WorkflowState> => {
    const res = await apiClient.patch<WorkflowState>(`/projects/${projectKey}/workflow-states/${id}/`, data)
    return res.data
  },

  delete: async (projectKey: string, id: string): Promise<void> => {
    await apiClient.delete(`/projects/${projectKey}/workflow-states/${id}/`)
  },
}
