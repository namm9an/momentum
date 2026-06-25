import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Target, RefreshCw, Pencil, Check, X, Plus, CheckCircle, RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { useEpics } from '../hooks/useEpics'
import { useEpicMutations } from '../hooks/useEpicMutations'
import { useIssues } from '@/modules/issue/hooks/useIssues'
import { IssueRow } from '@/modules/issue/components/IssueRow'
import { IssueListSkeleton } from '@/modules/issue/components/IssueListSkeleton'
import { CreateIssueModal } from '@/modules/issue/components/CreateIssueModal'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { MemberRole } from '@/shared/types/enums'

const STATUS_OPTIONS = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Stopped' },
]

const STATUS_CHIP: Record<string, string> = {
  backlog: 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
  in_progress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  done: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
}

export function EpicDetail() {
  const { key = '', epicId = '' } = useParams<{ key: string; epicId: string }>()
  const { data: epics = [], isLoading } = useEpics(key)
  const epic = epics.find(e => e.id === epicId)
  const { update } = useEpicMutations(key)
  const { data: issues = [], isLoading: issuesLoading } = useIssues(key, { epic: epicId })

  const [editingName, setEditingName] = useState(false)
  const [nameValue, setNameValue] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  const myRole = useMyRole()
  const isElevated = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN

  const startEditName = () => {
    setNameValue(epic?.name ?? '')
    setEditingName(true)
  }

  const saveName = () => {
    if (!nameValue.trim() || !epic) return
    update.mutate(
      { id: epic.id, data: { name: nameValue.trim() } },
      { onSuccess: () => toast.success('Name saved') },
    )
    setEditingName(false)
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw size={20} className="animate-spin text-[var(--text-muted)]" />
      </div>
    )
  }

  if (!epic) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-[var(--text-muted)]">Epic not found.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-[var(--border)] px-6 py-3">
        <Link
          to={`/app/projects/${key}/epics`}
          className="mb-2 flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={12} />
          All epics
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: epic.color }} />
            {editingName ? (
              <div className="flex items-center gap-1">
                <input
                  autoFocus
                  value={nameValue}
                  onChange={e => setNameValue(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditingName(false) }}
                  className="rounded border border-[var(--border)] bg-[var(--surface-hover)] px-2 py-0.5 text-base font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                <button onClick={saveName} className="rounded p-1 text-green-500 hover:bg-[var(--surface-hover)]"><Check size={14} /></button>
                <button onClick={() => setEditingName(false)} className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"><X size={14} /></button>
              </div>
            ) : (
              <button onClick={startEditName} className="group flex items-center gap-1.5">
                <h1 className="text-lg font-semibold text-[var(--text-primary)]">{epic.name}</h1>
                <Pencil size={12} className="text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            )}
          </div>
          <select
            value={epic.status}
            onChange={e => update.mutate(
              { id: epic.id, data: { status: e.target.value } },
              { onSuccess: () => toast.success('Status updated') },
            )}
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium border-0 outline-none cursor-pointer ${STATUS_CHIP[epic.status] ?? ''}`}
          >
            {STATUS_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        {epic.description && (
          <p className="mt-1 text-xs text-[var(--text-muted)]">{epic.description}</p>
        )}

        <div className="mt-3 flex items-center gap-3 flex-wrap">
          <span className="text-xs text-[var(--text-muted)]">{epic.issue_count ?? 0} task{(epic.issue_count ?? 0) !== 1 ? 's' : ''}</span>
          {epic.target_date && (
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <CalendarDays size={12} />
              <span>Due {epic.target_date}</span>
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            {isElevated && epic.status !== 'done' && epic.status !== 'cancelled' && (
              <button
                onClick={() => update.mutate(
                  { id: epic.id, data: { status: 'done' } },
                  { onSuccess: () => toast.success('Epic closed') },
                )}
                className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:border-emerald-500/50 hover:text-emerald-400 transition-colors"
              >
                <CheckCircle size={12} /> Close Epic
              </button>
            )}
            {isElevated && (epic.status === 'done' || epic.status === 'cancelled') && (
              <button
                onClick={() => update.mutate(
                  { id: epic.id, data: { status: 'backlog' } },
                  { onSuccess: () => toast.success('Epic reopened') },
                )}
                className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
              >
                <RotateCcw size={12} /> Reopen
              </button>
            )}
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 transition-opacity"
            >
              <Plus size={12} />
              Create task
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {issuesLoading ? (
          <IssueListSkeleton />
        ) : issues.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2">
            <Target size={24} className="text-[var(--text-muted)]" />
            <p className="text-sm text-[var(--text-muted)]">No tasks in this epic.</p>
          </div>
        ) : (
          <div>
            {issues.map(issue => (
              <IssueRow key={issue.id} issue={issue} />
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateIssueModal
          projectKey={key}
          defaultEpicId={epicId}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  )
}
