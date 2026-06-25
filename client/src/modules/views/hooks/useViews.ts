import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { viewsApi, type CreateViewData, type ViewFilters } from '../services/viewsApi'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'
import type { Issue } from '@/shared/types/models'

export function useViews() {
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useQuery({
    queryKey: ['views', slug],
    queryFn: () => viewsApi.list(slug),
    enabled: !!slug,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
}

export function useView(id: string) {
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useQuery({
    queryKey: ['views', slug, id],
    queryFn: () => viewsApi.get(slug, id),
    enabled: !!slug && !!id,
  })
}

export function useViewIssues(viewId: string, extraFilters?: Partial<ViewFilters>) {
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  const hasExtra = !!extraFilters && Object.keys(extraFilters).length > 0
  return useQuery<Issue[]>({
    queryKey: ['views', slug, viewId, 'issues', hasExtra ? extraFilters : null],
    queryFn: () =>
      hasExtra
        ? viewsApi.getIssuesWithEphemeral(slug, viewId, extraFilters!)
        : viewsApi.getIssues(slug, viewId),
    enabled: !!slug && !!viewId,
  })
}

export function useCreateView() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useMutation({
    mutationFn: (data: CreateViewData) => viewsApi.create(slug, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['views', slug] }),
  })
}

export function useUpdateView() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateViewData> }) =>
      viewsApi.update(slug, id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['views', slug] }),
  })
}

export function useDeleteView() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useMutation({
    mutationFn: (id: string) => viewsApi.delete(slug, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['views', slug] }),
  })
}

export function useStarView() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useMutation({
    mutationFn: (id: string) => viewsApi.star(slug, id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['views', slug] })
      qc.invalidateQueries({ queryKey: ['views', slug, id] })
    },
  })
}

export function useUnstarView() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()
  const slug = workspace?.slug ?? ''
  return useMutation({
    mutationFn: (id: string) => viewsApi.unstar(slug, id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['views', slug] })
      qc.invalidateQueries({ queryKey: ['views', slug, id] })
    },
  })
}
