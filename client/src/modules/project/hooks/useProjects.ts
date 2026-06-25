import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { projectApi, type CreateProjectData } from '../services/projectApi'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'

export function useProjects() {
  const workspace = useCurrentWorkspace()

  return useQuery({
    queryKey: queryKeys.projects.all(workspace?.slug ?? ''),
    queryFn: projectApi.list,
    enabled: !!workspace,
  })
}

export function useProject(key: string) {
  return useQuery({
    queryKey: queryKeys.projects.detail(key),
    queryFn: () => projectApi.get(key),
    enabled: !!key,
  })
}

export function useCreateProject() {
  const queryClient = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: (data: CreateProjectData) => projectApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all(workspace?.slug ?? '') })
    },
  })
}

export function useDeleteProject() {
  const queryClient = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: (key: string) => projectApi.delete(key),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all(workspace?.slug ?? '') })
    },
  })
}

export function useProjectMembers(projectKey: string) {
  return useQuery({
    queryKey: ['project-members', projectKey],
    queryFn: () => projectApi.listMembers(projectKey),
    enabled: !!projectKey,
  })
}

export function useAddProjectMember(projectKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role?: string }) =>
      projectApi.addMember(projectKey, userId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-members', projectKey] })
    },
  })
}

export function useRemoveProjectMember(projectKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (memberId: string) => projectApi.removeMember(projectKey, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-members', projectKey] })
    },
  })
}
