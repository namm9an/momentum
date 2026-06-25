import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { roadmapApi, type CreateInitiativeData } from '../services/roadmapApi'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'

export function useInitiatives() {
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useQuery({
    queryKey: ['initiatives', slug],
    queryFn: () => roadmapApi.listInitiatives(slug),
    enabled: !!slug,
  })
}

export function useCreateInitiative() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useMutation({
    mutationFn: (data: CreateInitiativeData) => roadmapApi.createInitiative(slug, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['initiatives', slug] }),
  })
}
