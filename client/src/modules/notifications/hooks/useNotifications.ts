import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/shared/lib/queryClient'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'
import { notifApi } from '../services/notifApi'
import type { Notification } from '@/shared/types/models'

interface NotificationListResponse {
  results: Notification[]
  unread_count: number
}

export function useNotifications() {
  const workspace = useCurrentWorkspace()
  return useQuery({
    queryKey: [...queryKeys.notifications.all(), workspace?.slug],
    queryFn: notifApi.list,
    enabled: !!workspace,
  })
}

export function useMarkAllRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: notifApi.markAllRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all() })
    },
  })
}

export function useMarkOneRead() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()

  return (notificationId: string) => {
    const queryKey = [...queryKeys.notifications.all(), workspace?.slug]

    qc.setQueryData<NotificationListResponse>(queryKey, (old) => {
      if (!old) return old
      const updatedResults = old.results.map((n) =>
        n.id === notificationId ? { ...n, is_read: true } : n,
      )
      return { results: updatedResults, unread_count: updatedResults.filter((n) => !n.is_read).length }
    })

    notifApi.markOneRead(notificationId)
      .then((updated) => {
        qc.setQueryData<NotificationListResponse>(queryKey, (old) => {
          if (!old) return old
          const updatedResults = old.results.map((n) => (n.id === notificationId ? updated : n))
          return { results: updatedResults, unread_count: updatedResults.filter((n) => !n.is_read).length }
        })
      })
      .catch(() => {
        qc.invalidateQueries({ queryKey: queryKeys.notifications.all() })
      })
  }
}

export function useArchiveOne() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: (id: string) => notifApi.archiveOne(id),
    onMutate: async (id) => {
      const queryKey = [...queryKeys.notifications.all(), workspace?.slug]
      await qc.cancelQueries({ queryKey })
      const previous = qc.getQueryData<NotificationListResponse>(queryKey)
      qc.setQueryData<NotificationListResponse>(queryKey, (old) => {
        if (!old) return old
        const updatedResults = old.results.filter((n) => n.id !== id)
        const newUnreadCount = updatedResults.filter((n) => !n.is_read).length
        return { results: updatedResults, unread_count: newUnreadCount }
      })
      return { previous, queryKey }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(ctx.queryKey, ctx.previous)
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all() })
    },
  })
}

export function useArchiveAll() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: notifApi.archiveAll,
    onMutate: async () => {
      const queryKey = [...queryKeys.notifications.all(), workspace?.slug]
      await qc.cancelQueries({ queryKey })
      const previous = qc.getQueryData<NotificationListResponse>(queryKey)
      qc.setQueryData<NotificationListResponse>(queryKey, () => ({
        results: [],
        unread_count: 0,
      }))
      return { previous, queryKey }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(ctx.queryKey, ctx.previous)
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all() })
    },
  })
}

// Permanently delete a single notification (hard delete, not archive).
export function useDeleteNotification() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: (id: string) => notifApi.deleteOne(id),
    onMutate: async (id) => {
      const queryKey = [...queryKeys.notifications.all(), workspace?.slug]
      await qc.cancelQueries({ queryKey })
      const previous = qc.getQueryData<NotificationListResponse>(queryKey)
      qc.setQueryData<NotificationListResponse>(queryKey, (old) => {
        if (!old) return old
        const updatedResults = old.results.filter((n) => n.id !== id)
        const newUnreadCount = updatedResults.filter((n) => !n.is_read).length
        return { results: updatedResults, unread_count: newUnreadCount }
      })
      return { previous, queryKey }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(ctx.queryKey, ctx.previous)
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all() })
    },
  })
}

// Permanently delete all of the caller's notifications.
export function useClearAll() {
  const qc = useQueryClient()
  const workspace = useCurrentWorkspace()

  return useMutation({
    mutationFn: notifApi.clearAll,
    onMutate: async () => {
      const queryKey = [...queryKeys.notifications.all(), workspace?.slug]
      await qc.cancelQueries({ queryKey })
      const previous = qc.getQueryData<NotificationListResponse>(queryKey)
      qc.setQueryData<NotificationListResponse>(queryKey, () => ({
        results: [],
        unread_count: 0,
      }))
      return { previous, queryKey }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(ctx.queryKey, ctx.previous)
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications.all() })
    },
  })
}
