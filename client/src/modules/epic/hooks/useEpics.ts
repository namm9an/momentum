import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { listEpics } from '../services/epicApi'

export function useEpics(projectKey: string) {
  return useQuery({
    queryKey: queryKeys.epics.all(projectKey),
    queryFn: () => listEpics(projectKey),
    enabled: !!projectKey,
  })
}
