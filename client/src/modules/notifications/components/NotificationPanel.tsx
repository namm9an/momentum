import { useState } from 'react'
import { X, CheckCheck, Bell, Trash2, ChevronDown } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import { useNotifications, useMarkAllRead, useMarkOneRead, useDeleteNotification, useClearAll } from '../hooks/useNotifications'
import { useNotificationSocket } from '../hooks/useNotificationSocket'
import { NotificationItem } from './NotificationItem'
import { NotificationThread } from './NotificationThread'
import { buildThreadsAndItems } from '../utils/buildThreads'
import type { Notification } from '@/shared/types/models'

type Tab = 'all' | 'assigned' | 'mentions'

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'assigned', label: 'Assigned to me' },
  { id: 'mentions', label: 'Mentions' },
]

function filterByTab(notifications: Notification[], tab: Tab): Notification[] {
  if (tab === 'assigned') {
    return notifications.filter(
      (n) => n.type === 'issue.assigned' || n.type === 'issue.unassigned',
    )
  }
  if (tab === 'mentions') {
    return notifications.filter(
      (n) => n.type === 'issue.mentioned' || n.type === 'issue.comment',
    )
  }
  return notifications
}

function isToday(iso: string): boolean {
  const d = new Date(iso)
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

function isYesterday(iso: string): boolean {
  const d = new Date(iso)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  return (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  )
}

type DateGroup = 'Today' | 'Yesterday' | 'Earlier'

function groupByDate(notifications: Notification[]): [DateGroup, Notification[]][] {
  const groups: Record<DateGroup, Notification[]> = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  }
  for (const n of notifications) {
    if (isToday(n.created_at)) groups.Today.push(n)
    else if (isYesterday(n.created_at)) groups.Yesterday.push(n)
    else groups.Earlier.push(n)
  }
  return (Object.entries(groups) as [DateGroup, Notification[]][]).filter(
    ([, items]) => items.length > 0,
  )
}

export function NotificationPanel() {
  const open = useUiStore((s) => s.notificationPanelOpen)
  const togglePanel = useUiStore((s) => s.toggleNotificationPanel)

  const [tab, setTab] = useState<Tab>('all')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const toggleGroup = (label: string) =>
    setCollapsed(prev => {
      const next = new Set(prev)
      next.has(label) ? next.delete(label) : next.add(label)
      return next
    })

  const { data, isLoading } = useNotifications()
  const { mutate: markAllRead, isPending: markingRead } = useMarkAllRead()
  const markOneRead = useMarkOneRead()
  const deleteOne = useDeleteNotification()
  const clearAll = useClearAll()

  useNotificationSocket()

  if (!open) return null

  const allNotifications = data?.results ?? []
  const unreadCount = data?.unread_count ?? 0
  const filtered = filterByTab(allNotifications, tab)
  const grouped = groupByDate(filtered)

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40" onClick={togglePanel} />

      {/* Panel */}
      <div className="fixed right-0 top-0 z-50 flex h-screen w-80 flex-col border-l border-[var(--border)] bg-[var(--surface)] shadow-xl">
        {/* Header */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Notifications
            {unreadCount > 0 && (
              <span className="ml-2 rounded-full bg-[var(--accent)]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--accent)]">
                {unreadCount}
              </span>
            )}
          </h2>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={() => markAllRead()}
                disabled={markingRead}
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50"
              >
                <CheckCheck size={12} />
                Mark all read
              </button>
            )}
            {allNotifications.length > 0 && (
              <button
                onClick={() => clearAll.mutate(undefined)}
                disabled={clearAll.isPending}
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-red-500 transition-colors disabled:opacity-50"
                title="Delete all notifications"
              >
                <Trash2 size={12} />
                Clear all
              </button>
            )}
            <button
              onClick={togglePanel}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
              aria-label="Close notifications"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 border-b border-[var(--border)]">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex-1 px-2 py-2 text-[11px] font-medium transition-colors',
                tab === t.id
                  ? 'border-b-2 border-[var(--accent)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {isLoading && (
            <p className="px-4 py-6 text-center text-sm text-[var(--text-muted)]">Loading…</p>
          )}

          {!isLoading && filtered.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-12">
              <Bell size={20} className="text-[var(--text-muted)]" />
              <p className="text-xs text-[var(--text-muted)]">
                {tab === 'all' ? "You're all caught up" : 'No notifications in this category'}
              </p>
            </div>
          )}

          {grouped.map(([label, items]) => (
            <div key={label}>
              <button
                onClick={() => toggleGroup(label)}
                className="sticky top-0 flex w-full items-center gap-1.5 bg-[var(--surface)] px-3 py-1.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
              >
                <ChevronDown
                  size={11}
                  className={cn('shrink-0 text-[var(--text-muted)] transition-transform', collapsed.has(label) && '-rotate-90')}
                />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {label}
                </span>
                <span className="ml-auto text-[10px] text-[var(--text-muted)] opacity-60">{items.length}</span>
              </button>
              {!collapsed.has(label) && (
                <div className="divide-y divide-[var(--border-subtle,var(--border))]">
                  {buildThreadsAndItems(items).map((entry) =>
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
                        onRead={entry.notification.is_read ? undefined : () => markOneRead(entry.notification.id)}
                        onArchive={entry.notification.is_read ? undefined : () => markOneRead(entry.notification.id)}
                        onDelete={() => deleteOne.mutate(entry.notification.id)}
                      />
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
