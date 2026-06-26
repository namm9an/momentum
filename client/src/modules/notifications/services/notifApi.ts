import { apiClient } from '@/shared/lib/api'
import type { Notification } from '@/shared/types/models'

export interface NotificationListResponse {
  results: Notification[]
  unread_count: number
}

export const notifApi = {
  list: async (): Promise<NotificationListResponse> => {
    const res = await apiClient.get<NotificationListResponse>('/notifications/')
    return res.data
  },

  markAllRead: async (): Promise<void> => {
    await apiClient.post('/notifications/mark-read/')
  },

  markOneRead: async (id: string): Promise<Notification> => {
    const res = await apiClient.post<Notification>(`/notifications/${id}/mark-read/`)
    return res.data
  },

  archiveOne: async (id: string): Promise<void> => {
    await apiClient.post(`/notifications/${id}/archive/`)
  },

  archiveAll: async (): Promise<void> => {
    await apiClient.post('/notifications/archive-all/')
  },

  deleteOne: async (id: string): Promise<void> => {
    await apiClient.delete(`/notifications/${id}/`)
  },

  clearAll: async (): Promise<void> => {
    await apiClient.post('/notifications/clear-all/')
  },
}
