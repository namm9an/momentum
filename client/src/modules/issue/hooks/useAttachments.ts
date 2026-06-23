import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { issueApi } from '../services/issueApi'
import { queryKeys } from '@/shared/lib/queryClient'

export function useUploadAttachment(projectKey: string, identifier: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (file: File) => issueApi.uploadAttachment(projectKey, identifier, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(identifier) })
    },
    onError: () => {
      toast.error('Failed to upload attachment')
    },
  })
}

export function useDeleteAttachment(projectKey: string, identifier: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (attachmentId: string) => issueApi.deleteAttachment(projectKey, identifier, attachmentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(identifier) })
    },
    onError: () => {
      toast.error('Failed to delete attachment')
    },
  })
}
