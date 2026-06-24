import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Filter, Rows3, Rows4, Plus, Layers2, Check, MoreHorizontal, Settings2, Trash2 } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { useUiStore, type BoardSwimlane } from '@/shared/stores/uiStore'
import { useBoardFilters } from '../hooks/useBoardFilters'
import { PRIORITY_LABELS } from '@/shared/lib/constants'
import { IssuePriority, MemberRole } from '@/shared/types/enums'
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { useDeleteProject } from '@/modules/project/hooks/useProjects'
import { useKeyboardShortcut } from '@/shared/hooks/useKeyboardShortcut'

const SWIMLANE_OPTIONS: { value: BoardSwimlane; label: string }[] = [
  { value: 'none',     label: 'None' },
  { value: 'assignee', label: 'Assignee' },
  { value: 'priority', label: 'Priority' },
  { value: 'estimate', label: 'Estimation Points' },
  { value: 'due_date', label: 'End Date' },
  { value: 'epic',     label: 'Epic' },
  { value: 'sprint',   label: 'Sprint' },
]

const VISIBLE_PRIORITIES = [IssuePriority.HIGH, IssuePriority.MEDIUM, IssuePriority.LOW]

interface Props {
  projectName?: string
  projectKey?: string
  onCreateTask?: () => void
}

export function BoardHeader({ projectName, projectKey, onCreateTask }: Props) {
  const { boardDensity, toggleBoardDensity, boardSwimlane, setBoardSwimlane } = useUiStore()
  const { priorityFilter, setPriorityFilter, activeFilterCount, resetAll } = useBoardFilters()
  const navigate = useNavigate()
  const myRole = useMyRole()
  const isOwner = myRole === MemberRole.OWNER
  const { mutate: deleteProject, isPending: deleting } = useDeleteProject()
  const [confirmDelete, setConfirmDelete] = useState(false)

  useKeyboardShortcut('c', () => onCreateTask?.(), { enabled: !!onCreateTask })

  function togglePriority(p: IssuePriority) {
    setPriorityFilter(
      priorityFilter.includes(p) ? priorityFilter.filter((x) => x !== p) : [...priorityFilter, p],
    )
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 border-b border-[var(--border)] pb-4">
      <h1 className="text-base font-semibold text-[var(--text-primary)]">
        {projectName ?? 'Board'}
      </h1>

      <div className="ml-auto flex items-center gap-2">
        {/* Priority filter chips */}
        <div className="flex items-center gap-1">
          <Filter size={13} className="text-[var(--text-muted)]" />
          {VISIBLE_PRIORITIES.map((p) => (
            <button
              key={p}
              onClick={() => togglePriority(p)}
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                priorityFilter.includes(p)
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {PRIORITY_LABELS[p]}
            </button>
          ))}
        </div>

        {/* Clear filters */}
        {activeFilterCount > 0 && (
          <button
            onClick={resetAll}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X size={11} />
            Clear ({activeFilterCount})
          </button>
        )}

        {/* Swimlane picker */}
        <DropdownMenu>
          <DropdownMenu.Trigger
            className={cn(
              'flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors',
              boardSwimlane !== 'none'
                ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
            )}
          >
            <Layers2 size={13} />
            Swimlane{boardSwimlane !== 'none' ? `: ${SWIMLANE_OPTIONS.find(o => o.value === boardSwimlane)?.label}` : ''}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="right">
            {SWIMLANE_OPTIONS.map((o) => (
              <DropdownMenu.Item key={o.value} onClick={() => setBoardSwimlane(o.value)}>
                <span className="flex w-3 items-center justify-center">
                  {boardSwimlane === o.value && <Check size={11} className="text-[var(--accent)]" />}
                </span>
                {o.label}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu>

        {/* Card density toggle */}
        <button
          onClick={toggleBoardDensity}
          className="rounded-md border border-[var(--border)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          title={boardDensity === 'compact' ? 'Comfortable cards' : 'Compact cards'}
        >
          {boardDensity === 'compact' ? <Rows3 size={14} /> : <Rows4 size={14} />}
        </button>

        {/* Create task */}
        <button
          onClick={onCreateTask}
          className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
        >
          <Plus size={13} />
          Create task
        </button>

        {/* Team ⋯ menu — owner only */}
        {isOwner && projectKey && (
          <DropdownMenu>
            <DropdownMenu.Trigger className="rounded-md border border-[var(--border)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]">
              <MoreHorizontal size={14} />
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="right">
              <DropdownMenu.Item onClick={() => navigate(`/app/projects/${projectKey}/settings`)}>
                <Settings2 size={13} />Team settings
              </DropdownMenu.Item>
              <DropdownMenu.Separator />
              <DropdownMenu.Item destructive onClick={() => setConfirmDelete(true)}>
                <Trash2 size={13} />Delete team
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
        )}
      </div>

      {/* Delete confirmation modal */}
      {confirmDelete && projectKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setConfirmDelete(false)}>
          <div
            className="w-80 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">Delete team</h2>
            <p className="mb-4 text-xs text-[var(--text-muted)]">
              This will permanently delete <strong>{projectName ?? projectKey}</strong> and all its tasks, sprints, and epics. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(false)}
                className="rounded-md px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={() => deleteProject(projectKey, { onSuccess: () => navigate('/app/projects') })}
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Delete team'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
