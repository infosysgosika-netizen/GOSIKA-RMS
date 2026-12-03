import { getData, postData, api } from '@/lib/api/client'
import type { NotificationItem, PaginationMeta } from '@/types'

export interface NotificationListParams {
  page?: number
  per_page?: number
  unread?: boolean | 0 | 1
  search?: string
}

export const notificationApi = {
  list: async (params?: NotificationListParams | Record<string, unknown>): Promise<{ data: NotificationItem[]; meta?: PaginationMeta }> => {
    const response = await api.get('/notifications', { params })
    return { data: response.data.data, meta: response.data.meta }
  },
  markRead: (id: string) => postData<NotificationItem>(`/notifications/${id}/read`),
  markAllRead: () => postData<{ message: string }>('/notifications/read-all'),
  unreadCount: () => getData<{ count: number }>('/notifications/unread-count'),
}
