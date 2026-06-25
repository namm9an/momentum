import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { createEpic, updateEpic, deleteEpic, type CreateEpicData, type UpdateEpicData } from '../services/epicApi'

export function useEpicMutations(projectKey: string) {
  const qc = useQueryClient()

  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.epics.all(projectKey) })

  const create = useMutation({
    mutationFn: (data: CreateEpicData) => createEpic(projectKey, data),
    onSuccess: invalidate,
  })

  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateEpicData }) => updateEpic(projectKey, id, data),
    onSuccess: invalidate,
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteEpic(projectKey, id),
    onSuccess: invalidate,
  })

  return { create, update, remove }
}
