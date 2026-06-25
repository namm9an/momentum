import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Trash2 } from 'lucide-react'
import type { Epic } from '@/shared/types/models'
import { dueDateClass } from '@/shared/lib/dateUtils'
import { useEpicMutations } from '../hooks/useEpicMutations'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { MemberRole } from '@/shared/types/enums'

const STATUS_CHIP: Record<string, string> = {
  backlog: 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
  in_progress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  done: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
}

interface Props {
  epic: Epic
  projectKey: string
  index?: number
  isClosed?: boolean
}

export function EpicCard({ epic, projectKey, index, isClosed }: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { remove } = useEpicMutations(projectKey)
  const role = useMyRole()
  const canDelete = role === MemberRole.OWNER || role === MemberRole.ADMIN
  const issueCount = epic.issue_count ?? 0

  return (
    <Link
      to={`/app/projects/${projectKey}/epics/${epic.id}`}
      className={`group block animate-in fade-in slide-in-from-bottom-1 duration-200 fill-mode-both rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${isClosed ? 'opacity-60' : ''}`}
      style={{ animationDelay: `${(index ?? 0) * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: epic.color }} />
          <h3 className="truncate font-medium text-[var(--text-primary)]">{epic.name}</h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isClosed && (
            <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              Closed
            </span>
          )}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP[epic.status] ?? ''}`}>
            {epic.status.replace('_', ' ')}
          </span>
          {canDelete && !confirmDelete && (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setConfirmDelete(true) }}
              className="opacity-0 group-hover:opacity-100 rounded p-1 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400 transition-all"
            >
              <Trash2 size={13} />
            </button>
          )}
          {canDelete && confirmDelete && (
            <div className="flex items-center gap-1" onClick={(e) => { e.preventDefault(); e.stopPropagation() }}>
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); remove.mutate(epic.id); setConfirmDelete(false) }}
                className="rounded px-2 py-0.5 text-[10px] font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20"
              >
                Delete
              </button>
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setConfirmDelete(false) }}
                className="rounded px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
      {epic.description && (
        <p className="mt-2 line-clamp-2 text-xs text-[var(--text-muted)]">{epic.description}</p>
      )}
      <div className="mt-4">
        <span className="text-xs text-[var(--text-muted)]">{issueCount} task{issueCount !== 1 ? 's' : ''}</span>
      </div>
      {epic.target_date && (
        <div className={`mt-3 flex items-center gap-1.5 text-xs ${dueDateClass(epic.target_date)}`}>
          <CalendarDays size={12} />
          <span>Due {epic.target_date}</span>
        </div>
      )}
    </Link>
  )
}
