import type { Notification } from '@/shared/types/models'
import type { NotifThreadData } from '../components/NotificationThread'

export type ThreadOrItem =
  | { kind: 'thread'; thread: NotifThreadData }
  | { kind: 'item'; notification: Notification }

export function buildThreadsAndItems(notifications: Notification[]): ThreadOrItem[] {
  const threadMap = new Map<string, Notification[]>()
  const singletons: Notification[] = []

  for (const n of notifications) {
    if (n.issue_id) {
      const existing = threadMap.get(n.issue_id) ?? []
      existing.push(n)
      threadMap.set(n.issue_id, existing)
    } else {
      singletons.push(n)
    }
  }

  const result: ThreadOrItem[] = []

  for (const [issue_id, items] of threadMap) {
    const sorted = [...items].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    )
    const latest = sorted[0]
    const identifier = (latest.data?.identifier ?? latest.data?.issue_identifier ?? '') as string
    const title = (latest.data?.issue_title ?? '') as string
    result.push({
      kind: 'thread',
      thread: {
        issue_id,
        identifier,
        title,
        items: sorted,
        hasUnread: sorted.some((n) => !n.is_read),
      },
    })
  }

  for (const n of singletons) {
    result.push({ kind: 'item', notification: n })
  }

  result.sort((a, b) => {
    const aTime = a.kind === 'thread' ? a.thread.items[0].updated_at : a.notification.updated_at
    const bTime = b.kind === 'thread' ? b.thread.items[0].updated_at : b.notification.updated_at
    return new Date(bTime).getTime() - new Date(aTime).getTime()
  })

  return result
}
