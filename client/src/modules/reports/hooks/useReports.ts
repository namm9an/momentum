import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { getBurndown, getVelocity, getFlow } from '../services/reportsApi'

export function useBurndown(projectKey: string, cycleId: string) {
  return useQuery({
    queryKey: queryKeys.reports.burndown(projectKey, cycleId),
    queryFn: () => getBurndown(projectKey, cycleId),
    enabled: !!projectKey && !!cycleId,
  })
}

export function useVelocity(projectKey: string) {
  return useQuery({
    queryKey: queryKeys.reports.velocity(projectKey),
    queryFn: () => getVelocity(projectKey),
    enabled: !!projectKey,
  })
}

export function useFlow(projectKey: string) {
  return useQuery({
    queryKey: queryKeys.reports.flow(projectKey),
    queryFn: () => getFlow(projectKey),
    enabled: !!projectKey,
  })
}
