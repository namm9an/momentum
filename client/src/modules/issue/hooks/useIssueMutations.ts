import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { issueApi, type CreateIssueData, type MoveIssueData, type UpdateIssueData } from '../services/issueApi'
import { queryKeys } from '@/shared/lib/queryClient'
import { boardQueryKey } from '@/modules/board/hooks/useBoardIssues'
import type { Issue } from '@/shared/types/models'

export function useMoveIssue(projectKey: string) {
  const qc = useQueryClient()
  const boardKey = boardQueryKey(projectKey)

  return useMutation({
    mutationFn: ({ identifier, ...data }: MoveIssueData & { identifier: string }) =>
      issueApi.move(projectKey, identifier, data),

    onMutate: async ({ identifier, workflow_state_id, position }) => {
      await qc.cancelQueries({ queryKey: boardKey })

      const snapshot = qc.getQueryData<Issue[]>(boardKey)

      qc.setQueryData<Issue[]>(
        boardKey,
        (issues) => issues?.map((i) => (i.identifier === identifier ? { ...i, workflow_state_id, position } : i)),
      )

      return { snapshot }
    },

    onError: (_err, _vars, context) => {
      qc.setQueryData(boardKey, context?.snapshot)
      toast.error('Failed to move issue')
    },

    onSettled: (_data, _err, vars) => {
      qc.invalidateQueries({ queryKey: boardKey })
      qc.invalidateQueries({ queryKey: queryKeys.issues.activity(vars.identifier) })
    },
  })
}

export function useCreateIssue(projectKey: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateIssueData) => issueApi.create(projectKey, data),

    onSuccess: () => {
      toast.success('Issue created')
      qc.invalidateQueries({ queryKey: ['issues', projectKey] })
    },

    onError: () => {
      toast.error('Failed to create issue')
    },
  })
}

export function useUpdateIssue(projectKey: string, identifier: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (data: UpdateIssueData) => issueApi.update(projectKey, identifier, data),

    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: queryKeys.issues.detail(identifier) })
      const snapshot = qc.getQueryData<Issue>(queryKeys.issues.detail(identifier))
      if (snapshot) {
        // Optimistically update scalar fields; relational fields (assignee, labels)
        // are corrected by onSuccess with the full server response.
        qc.setQueryData<Issue>(queryKeys.issues.detail(identifier), {
          ...snapshot,
          ...(data.priority  !== undefined && { priority: data.priority as Issue['priority'] }),
          ...(data.title     !== undefined && { title: data.title }),
          ...(data.due_date  !== undefined && { due_date: data.due_date ?? null }),
          ...(data.estimate  !== undefined && { estimate: data.estimate ?? null }),
        })
      }
      return { snapshot }
    },

    onError: (_err, _vars, context) => {
      if (context?.snapshot) {
        qc.setQueryData(queryKeys.issues.detail(identifier), context.snapshot)
      }
      toast.error('Failed to update issue')
    },

    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.issues.detail(identifier), updated)
      qc.invalidateQueries({ queryKey: ['issues', projectKey] })
      qc.invalidateQueries({ queryKey: ['issues', 'mine'] })
      qc.invalidateQueries({ queryKey: queryKeys.issues.activity(identifier) })
    },
  })
}

export function useUpdateAnyIssue(projectKey: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({ identifier, data }: { identifier: string; data: UpdateIssueData }) =>
      issueApi.update(projectKey, identifier, data),

    onMutate: async ({ identifier, data }) => {
      await qc.cancelQueries({ queryKey: queryKeys.issues.detail(identifier) })
      await qc.cancelQueries({ queryKey: ['issues', projectKey] })

      const snapshot = qc.getQueryData<Issue>(queryKeys.issues.detail(identifier))
      if (snapshot) {
        qc.setQueryData<Issue>(queryKeys.issues.detail(identifier), {
          ...snapshot,
          ...(data.priority  !== undefined && { priority: data.priority as Issue['priority'] }),
          ...(data.title     !== undefined && { title: data.title }),
          ...(data.due_date  !== undefined && { due_date: data.due_date ?? null }),
          ...(data.estimate  !== undefined && { estimate: data.estimate ?? null }),
          ...(data.cycle_id  !== undefined && { cycle_id: data.cycle_id ?? null }),
          ...(data.epic_id   !== undefined && { epic_id: data.epic_id ?? null }),
          ...(data.workflow_state_id !== undefined && { workflow_state_id: data.workflow_state_id ?? null }),
        })
      }
      return { snapshot }
    },

    onError: (_err, { identifier }, context) => {
      if (context?.snapshot) {
        qc.setQueryData(queryKeys.issues.detail(identifier), context.snapshot)
      }
      toast.error('Failed to update issue')
    },

    onSuccess: (updated, { identifier }) => {
      qc.setQueryData(queryKeys.issues.detail(identifier), updated)
      qc.invalidateQueries({ queryKey: ['issues', projectKey] })
      qc.invalidateQueries({ queryKey: ['issues', 'mine'] })
      qc.invalidateQueries({ queryKey: queryKeys.issues.activity(identifier) })
    },
  })
}

export function useQuickStatus(projectKey: string, identifier: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (issueStatus: string) => issueApi.quickStatus(projectKey, identifier, issueStatus),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.issues.detail(identifier), updated)
      qc.invalidateQueries({ queryKey: ['issues', projectKey] })
      qc.invalidateQueries({ queryKey: ['issues', 'mine'] })
    },
    onError: () => toast.error('Failed to update status'),
  })
}

/**
 * Status change driven by the cross-project My Tasks board. Uses the quick-status
 * endpoint so the server resolves the matching workflow_state_id, keeping both
 * fields in sync. Optimistically patches the ['issues','mine',...] caches.
 */
export function useUpdateMyIssueStatus() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({ projectKey, identifier, status }: { projectKey: string; identifier: string; status: Issue['status'] }) =>
      issueApi.quickStatus(projectKey, identifier, status),

    onMutate: async ({ identifier, status }) => {
      await qc.cancelQueries({ queryKey: ['issues', 'mine'] })
      const snapshots = qc.getQueriesData<Issue[]>({ queryKey: ['issues', 'mine'] })
      snapshots.forEach(([key, issues]) => {
        if (!issues) return
        qc.setQueryData<Issue[]>(key, issues.map((i) => (i.identifier === identifier ? { ...i, status } : i)))
      })
      return { snapshots }
    },

    onError: (_err, _vars, context) => {
      context?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data))
      toast.error('Failed to update task')
    },

    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['issues'] })
    },
  })
}

export function useBulkMoveNextSprint() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (identifiers: string[]) => issueApi.bulkMoveNextSprint(identifiers),

    onSuccess: ({ updated, skipped }) => {
      if (updated.length > 0) {
        toast.success(`${updated.length} issue${updated.length > 1 ? 's' : ''} moved to next sprint`)
        qc.invalidateQueries({ queryKey: ['issues'] })
      }
      if (skipped.length > 0) {
        toast.error(`${skipped.length} issue${skipped.length > 1 ? 's' : ''} skipped — no upcoming sprint found`)
      }
    },

    onError: () => {
      toast.error('Failed to move issues to next sprint')
    },
  })
}

export function useBulkUpdate() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: ({ identifiers, changes }: { identifiers: string[]; changes: Record<string, unknown> }) =>
      issueApi.bulkUpdate(identifiers, changes),

    onSuccess: () => {
      toast.success('Issues updated')
      qc.invalidateQueries({ queryKey: ['issues'] })
    },

    onError: () => {
      toast.error('Failed to update issues')
    },
  })
}

export function useDeleteIssue(projectKey: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (identifier: string) => issueApi.delete(projectKey, identifier),

    onMutate: async (identifier) => {
      await qc.cancelQueries({ queryKey: ['issues', projectKey] })

      const snapshots = qc.getQueriesData<Issue[]>({ queryKey: ['issues', projectKey] })

      snapshots.forEach(([key, issues]) => {
        if (!issues) return
        qc.setQueryData<Issue[]>(key, issues.filter((i) => i.identifier !== identifier))
      })

      return { snapshots }
    },

    onError: (_err, _vars, context) => {
      context?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data))
      toast.error('Failed to delete task')
    },

    onSuccess: () => {
      toast.success('Task deleted')
      qc.invalidateQueries({ queryKey: ['issues', projectKey] })
    },
  })
}
