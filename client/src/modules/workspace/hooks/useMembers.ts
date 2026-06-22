import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { workspaceApi } from '../services/workspaceApi'
import { useCurrentWorkspace } from './useWorkspace'

export function useMembers() {
  const workspace = useCurrentWorkspace()

  return useQuery({
    queryKey: queryKeys.workspaces.members(workspace?.slug ?? ''),
    queryFn: () => workspaceApi.getMembers(workspace!.slug),
    enabled: !!workspace,
  })
}

export function usePendingInvites() {
  const workspace = useCurrentWorkspace()
  return useQuery({
    queryKey: queryKeys.workspaces.pendingInvites(workspace?.slug ?? ''),
    queryFn: () => workspaceApi.getPendingInvites(workspace!.slug),
    enabled: !!workspace,
  })
}

export function useRemoveMember() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: (membershipId: string) => workspaceApi.removeMember(membershipId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workspaces.members(workspace?.slug ?? '') })
    },
  })
}
