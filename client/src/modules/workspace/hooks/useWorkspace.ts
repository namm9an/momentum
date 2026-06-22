import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { workspaceApi } from '../services/workspaceApi'
import { useWorkspaceStore } from '../stores/workspaceStore'

export function useWorkspaces() {
  const { currentWorkspace, setCurrentWorkspace, clearWorkspace } = useWorkspaceStore()

  const query = useQuery({
    queryKey: queryKeys.workspaces.all(),
    queryFn: workspaceApi.list,
  })

  useEffect(() => {
    if (!query.data || query.data.length === 0) return
    const slugs = query.data.map((w) => w.slug)
    if (currentWorkspace && !slugs.includes(currentWorkspace.slug)) {
      clearWorkspace()
      return
    }
    // Always sync from API — updates name/slug changes without requiring logout
    const fresh = currentWorkspace
      ? (query.data.find((w) => w.slug === currentWorkspace.slug) ?? query.data[0])
      : query.data[0]
    setCurrentWorkspace(fresh)
  }, [query.data, currentWorkspace?.slug, setCurrentWorkspace, clearWorkspace])

  return query
}

export function useCurrentWorkspace() {
  return useWorkspaceStore((s) => s.currentWorkspace)
}
