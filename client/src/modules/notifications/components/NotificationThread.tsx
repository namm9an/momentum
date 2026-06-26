import { useState } from 'react'
import { ChevronDown, ChevronRight, CheckCheck, Trash2 } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import type { Notification } from '@/shared/types/models'

function nameToHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
  return h
}

function getInitials(name: string): string {
  return name.split(' ').slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase() || '?'
}

function ActorAvatar({ name }: { name: string }) {
  const hue = nameToHue(name)
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
      style={{ backgroundColor: `hsl(${hue}, 58%, 42%)` }}
    >
      {getInitials(name)}
    </span>
  )
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d`
  return `${Math.floor(days / 7)}w`
}

function buildActionLine(notification: Notification): string {
  const d = notification.data ?? {}
  const actor = (d.actor_name ?? d.actor ?? 'Someone') as string
  switch (notification.type) {
    case 'issue.assigned':    return `${actor} assigned the task to you`
    case 'issue.unassigned':  return `${actor} unassigned you`
    case 'issue.status_changed': {
      const label = (d.status_label ?? d.new_status ?? '') as string
      return `${actor} changed status to ${label}`
    }
    case 'issue.priority_changed': {
      const p = (d.new_priority ?? '') as string
      return `${actor} changed priority to ${p}`
    }
    case 'comment.created': {
      const preview = (d.comment_preview ?? '') as string
      return preview ? `${actor} commented: ${preview}` : `${actor} commented`
    }
    default: return notification.title
  }
}

function getActorName(notification: Notification): string {
  const d = notification.data ?? {}
  return (d.actor_name ?? d.actor ?? d.requester_name ?? 'Someone') as string
}

export interface NotifThreadData {
  issue_id: string
  identifier: string
  title: string
  items: Notification[]
  hasUnread: boolean
}

interface Props {
  thread: NotifThreadData
  onReadOne: (id: string) => void
  onArchiveOne: (id: string) => void
  onArchiveAll: () => void
  onDeleteOne?: (id: string) => void
  onDeleteAll?: () => void
}

export function NotificationThread({ thread, onReadOne, onArchiveOne, onArchiveAll, onDeleteOne, onDeleteAll }: Props) {
  const [expanded, setExpanded] = useState(false)
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)

  const latest = thread.items[0]
  const latestActor = getActorName(latest)

  return (
    <div className="border-b border-[var(--border)]">
      {/* Thread header row */}
      <div
        className={cn(
          'group relative flex w-full cursor-pointer items-center gap-3 px-5 py-3 transition-colors hover:bg-[var(--surface-hover)]',
        )}
        onClick={() => setExpanded((v) => !v)}
      >
        {/* Unread dot */}
        <span
          className={cn(
            'absolute left-2 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full transition-opacity',
            thread.hasUnread ? 'bg-blue-500 opacity-100' : 'opacity-0',
          )}
        />

        {/* Chevron */}
        <span className="shrink-0 text-[var(--text-muted)]">
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>

        <ActorAvatar name={latestActor} />

        <div className="min-w-0 flex-1">
          <p className={cn('truncate text-[13px] leading-snug text-[var(--text-primary)]', thread.hasUnread ? 'font-semibold' : 'font-normal')}>
            {thread.identifier}&nbsp;&nbsp;{thread.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--text-muted)]">
            <span className="truncate">{buildActionLine(latest)}</span>
            {thread.items.length > 1 && (
              <span className="shrink-0 rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                {thread.items.length} events
              </span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={(e) => { e.stopPropagation(); onArchiveAll() }}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-all hover:text-[var(--accent)] group-hover:opacity-100"
            title="Mark all as read"
          >
            <CheckCheck size={15} />
          </button>
          {onDeleteAll && (
            <button
              onClick={(e) => { e.stopPropagation(); onDeleteAll() }}
              className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-all hover:text-red-500 group-hover:opacity-100"
              title="Delete all"
            >
              <Trash2 size={14} />
            </button>
          )}
          <span className="w-7 text-right text-[11px] text-[var(--text-muted)]">
            {relativeTime(latest.updated_at)}
          </span>
        </div>
      </div>

      {/* Expanded events */}
      {expanded && (
        <div className="border-t border-[var(--border)]/50 bg-[var(--surface)]/30">
          {thread.items.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                onReadOne(n.id)
                setActiveIssueId(thread.identifier)
              }}
              className="group flex w-full items-center gap-3 px-5 py-2.5 pl-14 text-left transition-colors hover:bg-[var(--surface-hover)]"
            >
              {/* unread dot */}
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : 'bg-blue-500')} />

              <ActorAvatar name={getActorName(n)} />

              <div className="min-w-0 flex-1">
                <p className={cn('truncate text-[12px] text-[var(--text-primary)]', n.is_read ? 'font-normal' : 'font-medium')}>
                  {buildActionLine(n)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={(e) => { e.stopPropagation(); onArchiveOne(n.id) }}
                  className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-all hover:text-[var(--accent)] group-hover:opacity-100"
                  title="Mark as read"
                >
                  <CheckCheck size={13} />
                </button>
                {onDeleteOne && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onDeleteOne(n.id) }}
                    className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-all hover:text-red-500 group-hover:opacity-100"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
                <span className="w-7 text-right text-[11px] text-[var(--text-muted)]">
                  {relativeTime(n.updated_at)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
