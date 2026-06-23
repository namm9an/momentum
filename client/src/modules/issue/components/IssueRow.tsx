import {
  AlertCircle, ArrowUp, ArrowDown, Minus, MoreHorizontal,
  Circle, CircleDot, Timer, CheckCircle2, XCircle, Eye,
} from 'lucide-react'
import { formatDistanceToNow, isToday, isPast, parseISO } from 'date-fns'
import type { Issue } from '@/shared/types/models'
import { IssueStatus, IssuePriority } from '@/shared/types/enums'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import { useSelectionStore } from '@/shared/stores/selectionStore'
import { Tooltip } from '@/shared/components/ui/Tooltip'
import { IssueContextMenu } from './IssueContextMenu'
import { useState } from 'react'

// --- Status indicator ---
const STATUS_ICON: Record<IssueStatus, React.ReactNode> = {
  [IssueStatus.BACKLOG]:     <Circle size={14} className="text-[var(--text-muted)]" />,
  [IssueStatus.TODO]:        <CircleDot size={14} className="text-gray-400" />,
  [IssueStatus.IN_PROGRESS]: <Timer size={14} className="text-amber-400" />,
  [IssueStatus.IN_REVIEW]:   <Eye size={14} className="text-purple-400" />,
  [IssueStatus.DONE]:        <CheckCircle2 size={14} className="text-emerald-500" />,
  [IssueStatus.CANCELLED]:   <XCircle size={14} className="text-red-400" />,
}

// --- Priority indicator ---
const PRIORITY_ICON: Record<IssuePriority, React.ReactNode> = {
  [IssuePriority.URGENT]: <AlertCircle size={14} className="text-red-500" />,
  [IssuePriority.HIGH]:   <ArrowUp size={14} className="text-orange-400" />,
  [IssuePriority.MEDIUM]: <Minus size={14} className="text-yellow-400" />,
  [IssuePriority.LOW]:    <ArrowDown size={14} className="text-blue-400" />,
  [IssuePriority.NONE]:   <MoreHorizontal size={14} className="text-[var(--text-muted)]" />,
}

function dueDateColorClass(dateStr: string): string {
  const d = parseISO(dateStr)
  if (isToday(d)) return 'text-orange-400'
  if (isPast(d)) return 'text-red-500'
  return 'text-[var(--text-muted)]'
}

function AssigneeAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string }) {
  if (avatarUrl) {
    return <img src={avatarUrl} alt={name} className="size-5 rounded-full object-cover" />
  }
  return (
    <span className="flex size-5 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-semibold text-white">
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

interface Props {
  issue: Issue
  onClick?: () => void
  showProject?: boolean
  allIds?: string[]
  focused?: boolean
  index?: number
}

export function IssueRow({ issue, onClick, showProject = false, allIds, focused = false, index }: Props) {
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const { selectedIds, toggle, selectRange } = useSelectionStore()
  const isSelected = selectedIds.has(issue.identifier)
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null)

  function handleRowClick(e: React.MouseEvent) {
    if (e.shiftKey && allIds) {
      e.preventDefault()
      const lastSelected = [...selectedIds].at(-1)
      const from = lastSelected ? allIds.indexOf(lastSelected) : -1
      const to = allIds.indexOf(issue.identifier)
      if (from !== -1 && to !== -1) {
        selectRange(allIds.slice(Math.min(from, to), Math.max(from, to) + 1))
      } else {
        toggle(issue.identifier)
      }
      return
    }
    setActiveIssueId(issue.identifier)
    onClick?.()
  }

  function handleCheckboxClick(e: React.MouseEvent) {
    e.stopPropagation()
    toggle(issue.identifier)
  }

  return (
    <button
      onClick={handleRowClick}
      onContextMenu={(e) => { e.preventDefault(); setMenuPos({ x: e.clientX, y: e.clientY }) }}
      tabIndex={0}
      data-issue-row={issue.identifier}
      className={cn(
        'group grid h-9 w-full items-center border-b border-[var(--border)] px-4',
        'text-left transition-colors hover:bg-[var(--surface-hover)]',
        'animate-in fade-in slide-in-from-bottom-1 duration-200 fill-mode-both',
        isSelected && 'bg-[var(--accent)]/5',
        focused && !isSelected && 'bg-[var(--surface-hover)] outline-none ring-1 ring-inset ring-[var(--accent)]/50',
      )}
      style={{ gridTemplateColumns: '16px 16px 80px 1fr 160px 120px 50px 24px', gap: '12px', animationDelay: `${(index ?? 0) * 40}ms` }}
    >
      {/* Checkbox on hover/selected, priority icon otherwise */}
      <span className="flex items-center" onClick={handleCheckboxClick}>
        <span className={cn('flex items-center', isSelected ? 'block' : 'hidden group-hover:block')}>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {}}
            className="size-3.5 cursor-pointer accent-[var(--accent)]"
          />
        </span>
        <span className={cn('flex items-center', isSelected ? 'hidden' : 'block group-hover:hidden')}>
          {PRIORITY_ICON[issue.priority as IssuePriority] ?? PRIORITY_ICON[IssuePriority.NONE]}
        </span>
      </span>

      {/* Status */}
      <span className="flex items-center">
        {STATUS_ICON[issue.status as IssueStatus] ?? STATUS_ICON[IssueStatus.BACKLOG]}
      </span>

      {/* Identifier */}
      <span className="font-mono text-xs text-[var(--text-muted)]">
        {issue.identifier}
      </span>

      {/* Title (with optional project badge) */}
      <span className="flex min-w-0 items-center gap-1.5">
        {showProject && issue.project_key && (
          <span className="shrink-0 rounded bg-[var(--surface-hover)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]">
            {issue.project_key}
          </span>
        )}
        <span className="truncate text-sm text-[var(--text-primary)]">{issue.title}</span>
      </span>

      {/* Labels */}
      <span className="flex items-center gap-1 overflow-hidden">
        {issue.labels?.slice(0, 2).map((label) => (
          <span
            key={label.id}
            className="truncate rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
            style={{ backgroundColor: label.color }}
          >
            {label.name}
          </span>
        ))}
        {(issue.labels?.length ?? 0) > 2 && (
          <Tooltip content={issue.labels!.slice(2).map((l) => l.name).join(', ')} delay={300}>
            <span className="shrink-0 rounded-full border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              +{issue.labels!.length - 2}
            </span>
          </Tooltip>
        )}
      </span>

      {/* Due date + sub-issue count */}
      <span className="flex items-center gap-2 truncate text-xs">
        <span className={cn('truncate', issue.due_date ? dueDateColorClass(issue.due_date) : 'text-[var(--text-muted)]')}>
          {issue.due_date ? formatDistanceToNow(new Date(issue.due_date), { addSuffix: true }) : ''}
        </span>
        {(issue.sub_issue_count ?? 0) > 0 && (
          <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
            ▸ {issue.completed_sub_issue_count ?? 0}/{issue.sub_issue_count}
          </span>
        )}
      </span>

      {/* Estimate */}
      <span className="text-xs text-[var(--text-muted)]">
        {issue.estimate != null ? `${issue.estimate}p` : '—'}
      </span>

      {/* Assignee */}
      <span className="flex items-center">
        {issue.assignee ? (
          <AssigneeAvatar
            name={issue.assignee.full_name || issue.assignee.email}
            avatarUrl={issue.assignee.avatar_url}
          />
        ) : (
          <span className="flex size-5 items-center justify-center rounded-full border border-dashed border-[var(--border)]" />
        )}
      </span>
      {menuPos && (
        <IssueContextMenu issue={issue} position={menuPos} onClose={() => setMenuPos(null)} />
      )}
    </button>
  )
}
