import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { workflowStateApi, type CreateWorkflowStateData, type UpdateWorkflowStateData } from '../services/workflowStateApi'

export const workflowStateKeys = {
  all: (projectKey: string) => ['workflow-states', projectKey] as const,
}

export function useWorkflowStates(projectKey: string) {
  return useQuery({
    queryKey: workflowStateKeys.all(projectKey),
    queryFn: () => workflowStateApi.list(projectKey),
    enabled: !!projectKey,
    staleTime: 60_000,
  })
}

export function useWorkflowStateMutations(projectKey: string) {
  const qc = useQueryClient()
  const key = workflowStateKeys.all(projectKey)

  const create = useMutation({
    mutationFn: (data: CreateWorkflowStateData) => workflowStateApi.create(projectKey, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateWorkflowStateData }) =>
      workflowStateApi.update(projectKey, id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  })

  const remove = useMutation({
    mutationFn: (id: string) => workflowStateApi.delete(projectKey, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  })

  return { create, update, remove }
}
