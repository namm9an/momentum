import { useState, useEffect, useCallback } from 'react'
import { CheckCheck, Inbox, Trash2 } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import {
  useNotifications,
  useMarkAllRead,
  useMarkOneRead,
  useDeleteNotification,
  useClearAll,
} from '../hooks/useNotifications'
import { useNotificationSocket } from '../hooks/useNotificationSocket'
import { NotificationItem } from './NotificationItem'
import { NotificationThread } from './NotificationThread'
import { buildThreadsAndItems } from '../utils/buildThreads'
import type { Notification } from '@/shared/types/models'

type Tab = 'all' | 'assigned' | 'comments'

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'comments', label: 'Comments' },
]

function filterByTab(notifications: Notification[], tab: Tab): Notification[] {
  if (tab === 'assigned') {
    return notifications.filter(
      (n) => n.type === 'issue.assigned' || n.type === 'issue.unassigned',
    )
  }
  if (tab === 'comments') {
    return notifications.filter(
      (n) => n.type === 'comment.created' || n.type === 'issue.mentioned',
    )
  }
  return notifications
}

function isToday(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
}

function isYesterday(iso: string): boolean {
  const d = new Date(iso)
  const y = new Date()
  y.setDate(y.getDate() - 1)
  return d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()
}

type DateGroup = 'Today' | 'Yesterday' | 'Earlier'

import type { ThreadOrItem } from '../utils/buildThreads'

function getEntryTime(entry: ThreadOrItem): string {
  return entry.kind === 'thread' ? entry.thread.items[0].updated_at : entry.notification.updated_at
}

function groupEntriesByDate(entries: ThreadOrItem[]): [DateGroup, ThreadOrItem[]][] {
  const groups: Record<DateGroup, ThreadOrItem[]> = { Today: [], Yesterday: [], Earlier: [] }
  for (const e of entries) {
    const t = getEntryTime(e)
    if (isToday(t)) groups.Today.push(e)
    else if (isYesterday(t)) groups.Yesterday.push(e)
    else groups.Earlier.push(e)
  }
  return (Object.entries(groups) as [DateGroup, ThreadOrItem[]][]).filter(([, items]) => items.length > 0)
}

export function InboxPage() {
  const [tab, setTab] = useState<Tab>('all')

  const { data, isLoading } = useNotifications()
  const { mutate: markAllRead, isPending: markingAll } = useMarkAllRead()
  const markOneRead = useMarkOneRead()
  const deleteOne = useDeleteNotification()
  const clearAll = useClearAll()

  useNotificationSocket()

  const allNotifications = data?.results ?? []
  const unreadCount = data?.unread_count ?? 0
  const filtered = filterByTab(allNotifications, tab)
  const entries = buildThreadsAndItems(filtered)
  const grouped = groupEntriesByDate(entries)

  // j/k keyboard navigation over flat filtered list (best-effort)
  const flatIds = filtered.map((n) => n.id)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    if (e.key !== 'j' && e.key !== 'k') return
    e.preventDefault()
    if (flatIds.length === 0) return
    const currentIdx = selectedId ? flatIds.indexOf(selectedId) : -1
    const nextIdx = e.key === 'j'
      ? (currentIdx < flatIds.length - 1 ? currentIdx + 1 : 0)
      : (currentIdx > 0 ? currentIdx - 1 : flatIds.length - 1)
    setSelectedId(flatIds[nextIdx])
  }, [flatIds, selectedId])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-3">
        <div className="flex items-center gap-2">
          <Inbox size={15} className="text-[var(--text-muted)]" />
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">Inbox</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[11px] font-medium text-blue-500">
              {unreadCount}
            </span>
          )}
        </div>
        {filtered.length > 0 && (
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={() => markAllRead()}
                disabled={markingAll}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[12px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <CheckCheck size={13} />
                Mark all as read
              </button>
            )}
            <button
              onClick={() => clearAll.mutate(undefined)}
              disabled={clearAll.isPending}
              className="flex items-center gap-1.5 rounded px-2 py-1 text-[12px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-red-500 disabled:opacity-50"
              title="Delete all notifications"
            >
              <Trash2 size={13} />
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex shrink-0 border-b border-[var(--border)]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'px-5 py-2 text-[12px] font-medium transition-colors',
              tab === t.id
                ? 'border-b-2 border-[var(--accent)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading && (
          <div className="divide-y divide-[var(--border)]">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 px-6 py-3">
                <div className="h-8 w-8 animate-pulse rounded-full bg-[var(--surface-hover)]" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--surface-hover)]" />
                  <div className="h-2.5 w-1/2 animate-pulse rounded bg-[var(--surface-hover)]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface-hover)]">
              <Inbox size={24} className="text-[var(--text-muted)]" />
            </div>
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              {tab === 'all' ? "You're all caught up" : 'No notifications here'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              Assignments, status changes, and comments land here.
            </p>
          </div>
        )}

        {grouped.map(([label, items]) => (
          <div key={label}>
            <p className="sticky top-0 z-10 border-b border-[var(--border)] bg-[var(--background)] px-6 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {label}
            </p>
            {items.map((entry) =>
              entry.kind === 'thread' ? (
                <NotificationThread
                  key={entry.thread.issue_id}
                  thread={entry.thread}
                  onReadOne={(id) => markOneRead(id)}
                  onArchiveOne={(id) => markOneRead(id)}
                  onArchiveAll={() => entry.thread.items.forEach((n) => markOneRead(n.id))}
                  onDeleteOne={(id) => deleteOne.mutate(id)}
                  onDeleteAll={() => entry.thread.items.forEach((n) => deleteOne.mutate(n.id))}
                />
              ) : (
                <NotificationItem
                  key={entry.notification.id}
                  notification={entry.notification}
                  isSelected={selectedId === entry.notification.id}
                  onRead={entry.notification.is_read ? undefined : () => markOneRead(entry.notification.id)}
                  onArchive={entry.notification.is_read ? undefined : () => markOneRead(entry.notification.id)}
                  onDelete={() => deleteOne.mutate(entry.notification.id)}
                />
              )
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
