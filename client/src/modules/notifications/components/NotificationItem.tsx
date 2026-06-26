import { useState } from 'react'
import { CheckCheck, Trash2 } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import { TeamRequestModal } from './TeamRequestModal'
import { MemberAddedModal } from './MemberAddedModal'
import type { Notification } from '@/shared/types/models'

function nameToHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
  return h
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase() || '?'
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

function buildIssueLine(notification: Notification): string {
  const d = notification.data ?? {}
  if (notification.type === 'project.member_added') {
    return (d.project_name ?? 'A team') as string
  }
  const identifier = (d.identifier ?? d.issue_identifier ?? '') as string
  const title = (d.issue_title ?? '') as string
  if (identifier && title) return `${identifier}  ${title}`
  if (identifier) return identifier
  return notification.title
}

function buildActionLine(notification: Notification): string {
  const d = notification.data ?? {}
  const actor = (d.actor_name ?? d.actor ?? 'Someone') as string

  switch (notification.type) {
    case 'project.member_added':
      return "You've been added to this team 👋"
    case 'team_request': {
      const workspace = (d.workspace ?? '') as string
      return workspace ? `Wants to join a team in ${workspace}` : 'Requesting team access'
    }
    case 'issue.assigned':
      return `${actor} assigned the task to you`
    case 'issue.unassigned':
      return `${actor} unassigned you from the task`
    case 'issue.status_changed': {
      const label = (d.status_label ?? d.new_status ?? '') as string
      return `${actor} changed status to ${label}`
    }
    case 'issue.priority_changed': {
      const priority = (d.new_priority ?? '') as string
      return `${actor} changed priority to ${priority}`
    }
    case 'issue.comment':
    case 'issue.mentioned': {
      const preview = (d.comment_preview ?? '') as string
      return preview ? `${actor} commented: ${preview}` : `${actor} commented`
    }
    default:
      return notification.title
  }
}

interface Props {
  notification: Notification
  isSelected?: boolean
  onRead?: () => void
  onArchive?: () => void
  onDelete?: () => void
}

export function NotificationItem({ notification, isSelected, onRead, onArchive, onDelete }: Props) {
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const [showTeamModal, setShowTeamModal] = useState(false)
  const [showMemberModal, setShowMemberModal] = useState(false)

  const identifier = [
    notification.data?.issue_identifier,
    notification.data?.identifier,
  ].find((v): v is string => typeof v === 'string')

  const actorName = (() => {
    const fromData = (notification.data?.actor_name ?? notification.data?.actor ?? notification.data?.requester_name ?? '') as string
    if (fromData) return fromData
    if (notification.type === 'project.member_added') {
      const m = notification.title.match(/^(.+?) added you to /)
      if (m) return m[1]
    }
    return 'Someone'
  })()
  const issueLine = buildIssueLine(notification)
  const actionLine = buildActionLine(notification)

  function handleClick() {
    if (notification.type === 'team_request') {
      setShowTeamModal(true)
      return
    }
    if (notification.type === 'project.member_added') {
      setShowMemberModal(true)
      return
    }
    onRead?.()
    if (identifier) setActiveIssueId(identifier)
  }

  function handleArchive(e: React.MouseEvent) {
    e.stopPropagation()
    onArchive?.()
  }

  function handleDelete(e: React.MouseEvent) {
    e.stopPropagation()
    onDelete?.()
  }

  return (
    <>
    <button
      onClick={handleClick}
      className={cn(
        'group relative flex w-full items-center gap-3 px-5 py-3 text-left transition-colors cursor-pointer',
        isSelected
          ? 'bg-[var(--surface-hover)]'
          : 'hover:bg-[var(--surface-hover)]',
      )}
    >
      {/* Unread dot */}
      <span
        className={cn(
          'absolute left-2 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full transition-opacity',
          notification.is_read ? 'opacity-0' : 'bg-blue-500 opacity-100',
        )}
      />

      <ActorAvatar name={actorName} />

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'truncate text-[13px] leading-snug text-[var(--text-primary)]',
            notification.is_read ? 'font-normal' : 'font-semibold',
          )}
        >
          {issueLine}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] leading-snug text-[var(--text-muted)]">
          <span className="truncate">{actionLine}</span>
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {notification.is_read && (
          <CheckCheck size={13} className="text-blue-500 opacity-70" />
        )}
        {onArchive && (
          <button
            onClick={handleArchive}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-all hover:text-[var(--accent)] group-hover:opacity-100"
            title="Mark as read"
          >
            <CheckCheck size={15} />
          </button>
        )}
        {onDelete && (
          <button
            onClick={handleDelete}
            className="rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-all hover:text-red-500 group-hover:opacity-100"
            title="Delete notification"
          >
            <Trash2 size={14} />
          </button>
        )}
        <span className="w-7 text-right text-[11px] text-[var(--text-muted)]">
          {relativeTime(notification.updated_at)}
        </span>
      </div>
    </button>

    {showMemberModal && (
      <MemberAddedModal
        projectName={(notification.data?.project_name ?? 'Your team') as string}
        projectKey={(notification.data?.project_key ?? '') as string}
        projectColor={(notification.data?.project_color ?? '') as string}
        addedBy={actorName}
        onClose={() => setShowMemberModal(false)}
        onDone={() => { setShowMemberModal(false); onRead?.(); onArchive?.() }}
      />
    )}

    {showTeamModal && (
      <TeamRequestModal
        requesterName={(notification.data?.requester_name ?? '') as string}
        requesterEmail={(notification.data?.requester_email ?? '') as string}
        workspaceName={(notification.data?.workspace ?? 'your workspace') as string}
        requestedAt={notification.created_at}
        onClose={() => setShowTeamModal(false)}
        onDone={() => {
          setShowTeamModal(false)
          onRead?.()
          onArchive?.()
        }}
      />
    )}
    </>
  )
}
