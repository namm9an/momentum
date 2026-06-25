import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, RefreshCw, CalendarCheck, Zap, Clock, Plus, Play, Flag, Pencil, Loader2, Users } from 'lucide-react'
import { Avatar } from '@/shared/components/ui/Avatar'
import { useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useCycle } from '../hooks/useCycle'
import { useSetIssueCycle, useUpdateCycle } from '../hooks/useCycleMutations'
import { CycleProgressBar } from './CycleProgressBar'
import { useIssues } from '@/modules/issue/hooks/useIssues'
import { IssueRow } from '@/modules/issue/components/IssueRow'
import { IssueListSkeleton } from '@/modules/issue/components/IssueListSkeleton'
import { CreateIssueModal } from '@/modules/issue/components/CreateIssueModal'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'
import { MemberRole } from '@/shared/types/enums'
import { apiClient } from '@/shared/lib/api'
import type { Issue } from '@/shared/types/models'
import type { VelocityPoint } from '@/modules/reports/services/reportsApi'

// Inline-editable sprint goal stored on the cycle description
function SprintGoal({ cycle, projectKey }: { cycle: { id: string; description?: string }; projectKey: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(cycle.description ?? '')
  const { mutate: updateCycle, isPending: isSaving } = useUpdateCycle(projectKey, cycle.id)

  function save() {
    const trimmed = draft.trim()
    if (trimmed !== (cycle.description ?? '')) {
      updateCycle({ description: trimmed }, {
        onSuccess: () => toast.success('Sprint goal saved'),
      })
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <div className="mt-1 flex items-center gap-2">
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
            if (e.key === 'Escape') { setDraft(cycle.description ?? ''); setEditing(false) }
          }}
          placeholder="What should this sprint achieve?"
          className="w-full max-w-xl rounded border border-[var(--accent)]/40 bg-transparent px-2 py-1 text-[13px] text-[var(--text-primary)] outline-none"
        />
        {isSaving && (
          <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Loader2 size={10} className="animate-spin" />
            Saving…
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="mt-1 flex items-center gap-2">
      <button
        onClick={() => { setDraft(cycle.description ?? ''); setEditing(true) }}
        className="group flex items-center gap-1.5 rounded px-1 py-0.5 -mx-1 text-left text-[13px] transition-colors hover:bg-[var(--surface-hover)]"
      >
        <Flag size={12} className="shrink-0 text-[var(--text-muted)]" />
        {cycle.description ? (
          <span className="text-[var(--text-secondary)]">{cycle.description}</span>
        ) : (
          <span className="text-[var(--text-muted)]">Add sprint goal…</span>
        )}
        <Pencil size={10} className="shrink-0 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
      </button>
      {isSaving && (
        <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <Loader2 size={10} className="animate-spin" />
          Saving…
        </span>
      )}
    </div>
  )
}

// Summary shown before completing a sprint; moves unfinished tasks back to backlog
function CompleteSprintModal({ issues, onConfirm, onClose, isPending }: {
  issues: Issue[]
  onConfirm: () => void
  onClose: () => void
  isPending: boolean
}) {
  const done = issues.filter((i) => i.status === 'done' || i.status === 'cancelled')
  const incomplete = issues.filter((i) => i.status !== 'done' && i.status !== 'cancelled')
  const donePoints = done.reduce((s, i) => s + (i.estimate ?? 0), 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
        <div className="border-b border-[var(--border)] px-5 py-4">
          <h2 className="font-semibold text-[var(--text-primary)]">Complete sprint</h2>
        </div>
        <div className="space-y-3 px-5 py-4 text-sm">
          <div className="flex items-center justify-between rounded-md bg-[var(--surface-hover)] px-3 py-2">
            <span className="text-[var(--text-muted)]">Completed</span>
            <span className="font-medium text-[var(--text-primary)]">
              {done.length} of {issues.length} tasks · {donePoints} pts
            </span>
          </div>
          {incomplete.length > 0 && (
            <p className="text-[13px] text-[var(--text-muted)]">
              {incomplete.length} unfinished {incomplete.length === 1 ? 'task' : 'tasks'} will move
              back to the backlog.
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? 'Completing…' : 'Complete sprint'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Assignee breakdown collapsible — grouped by assignee with task count
function AssigneeBreakdown({ issues }: { issues: Issue[] }) {
  interface AssigneeGroup {
    id: string
    name: string
    avatarUrl?: string | null
    count: number
  }

  const groups: AssigneeGroup[] = []
  const seen = new Map<string, AssigneeGroup>()

  for (const issue of issues) {
    const assignee = issue.assignee as ({ id: string; full_name?: string; email?: string; avatar_url?: string | null } | null)
    const key = assignee?.id ?? '__unassigned__'
    const name = assignee
      ? (assignee.full_name ?? assignee.email ?? 'Unknown')
      : 'Unassigned'
    if (seen.has(key)) {
      seen.get(key)!.count++
    } else {
      const g: AssigneeGroup = { id: key, name, avatarUrl: assignee?.avatar_url ?? null, count: 1 }
      seen.set(key, g)
      groups.push(g)
    }
  }

  groups.sort((a, b) => b.count - a.count)

  if (groups.length === 0) return null

  return (
    <details className="border-t border-[var(--border)]">
      <summary className="flex cursor-pointer select-none items-center gap-2 px-6 py-3 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors list-none [&::-webkit-details-marker]:hidden">
        <Users size={14} className="text-[var(--text-muted)]" />
        Assignee breakdown
        <span className="ml-auto text-xs font-normal text-[var(--text-muted)]">
          {groups.length} {groups.length === 1 ? 'person' : 'people'}
        </span>
      </summary>
      <ul className="divide-y divide-[var(--border)] px-4 pb-2 pt-1">
        {groups.map((g) => (
          <li key={g.id} className="flex items-center gap-3 py-3">
            <Avatar size="md" src={g.avatarUrl} name={g.name} />
            <span className="flex-1 text-sm font-medium text-[var(--text-primary)]">{g.name}</span>
            <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              {g.count} {g.count === 1 ? 'task' : 'tasks'}
            </span>
          </li>
        ))}
      </ul>
    </details>
  )
}

export function CycleDetail() {
  const { key = '', cycleId = '' } = useParams<{ key: string; cycleId: string }>()
  const [showCreate, setShowCreate] = useState(false)
  const [showComplete, setShowComplete] = useState(false)
  const setIssueCycle = useSetIssueCycle(key)
  const { mutate: updateCycle, isPending: updatingCycle } = useUpdateCycle(key, cycleId)
  const { data: cycle, isLoading: cycleLoading } = useCycle(key, cycleId)
  const { data: issues = [], isLoading: issuesLoading } = useIssues(key, { cycle: cycleId, is_triage: false })

  // Avg velocity: reuse project-level velocity endpoint (same data as SprintReportsPage)
  const { data: velocityData = [] } = useQuery<VelocityPoint[]>({
    queryKey: ['reports', 'velocity', key],
    queryFn: async () => {
      const res = await apiClient.get<VelocityPoint[]>(`/projects/${key}/cycles/velocity/`)
      return res.data
    },
    enabled: !!key,
  })

  const avgVelocity =
    velocityData.length > 0
      ? Math.round(
          velocityData.reduce((sum, v) => sum + v.completed_points, 0) / velocityData.length
        )
      : null

  function startSprint() {
    updateCycle({ status: 'active' }, {
      onSuccess: () => toast.success('Sprint started'),
      onError: () => toast.error('Could not start sprint'),
    })
  }

  function completeSprint() {
    const incomplete = issues.filter((i) => i.status !== 'done' && i.status !== 'cancelled')
    incomplete.forEach((i) => setIssueCycle.mutate({ identifier: i.identifier, cycleId: null }))
    updateCycle({ status: 'completed' }, {
      onSuccess: () => { toast.success('Sprint completed'); setShowComplete(false) },
      onError: () => toast.error('Could not complete sprint'),
    })
  }

  const totalPoints = issues.reduce((sum, i) => sum + (i.estimate ?? 0), 0)
  const daysRemaining = cycle?.end_date
    ? Math.max(0, Math.ceil((new Date(cycle.end_date).getTime() - Date.now()) / 86400000))
    : null

  if (cycleLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw size={20} className="animate-spin text-[var(--text-muted)]" />
      </div>
    )
  }

  if (!cycle) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-[var(--text-muted)]">Cycle not found.</p>
      </div>
    )
  }

  return (
    <>
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-[var(--border)] px-6 py-3">
        <Link
          to={`/app/projects/${key}/cycles`}
          className="mb-2 flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={12} />
          All sprints
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">{cycle.name}</h1>
            <p className="text-xs text-[var(--text-muted)]">
              {cycle.start_date} → {cycle.end_date}
            </p>
            <SprintGoal cycle={cycle} projectKey={key} />
          </div>
          <div className="mt-1 flex shrink-0 items-center gap-2">
            <RoleGuard roles={[MemberRole.OWNER, MemberRole.ADMIN]}>
              {cycle.status === 'upcoming' && (
                <button
                  onClick={startSprint}
                  disabled={updatingCycle}
                  className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Play size={12} />
                  Start sprint
                </button>
              )}
              {cycle.status === 'active' && (
                <button
                  onClick={() => setShowComplete(true)}
                  className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <CalendarCheck size={12} />
                  Complete sprint
                </button>
              )}
            </RoleGuard>
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 transition-opacity"
            >
              <Plus size={12} />
              Create task
            </button>
            <Link
              to={`/app/projects/${key}/cycles/${cycleId}/planning`}
              className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <CalendarCheck size={12} />
              Plan Sprint
            </Link>
            <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)] capitalize">
              {cycle.status}
            </span>
          </div>
        </div>
        {/* Sprint metrics */}
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="max-w-sm flex-1">
            <CycleProgressBar
              progress={cycle.progress}
              issueCounts={cycle.issue_counts_by_status}
            />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {totalPoints > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Zap size={12} className="text-amber-400" />
                <span className="font-medium text-[var(--text-primary)]">{totalPoints}</span> pts
                {avgVelocity !== null && (
                  <span className="text-[var(--text-muted)]">
                    {' '}· Avg:{' '}
                    <span className="font-medium text-[var(--text-secondary)]">{avgVelocity} pts/sprint</span>
                  </span>
                )}
              </div>
            )}
            {daysRemaining !== null && (
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Clock size={12} className={daysRemaining <= 2 ? 'text-red-400' : 'text-[var(--text-muted)]'} />
                <span className={`font-medium ${daysRemaining <= 2 ? 'text-red-400' : 'text-[var(--text-primary)]'}`}>
                  {daysRemaining}
                </span> days left
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Task list */}
      <div className="flex-1 overflow-y-auto">
        {issuesLoading ? (
          <IssueListSkeleton />
        ) : issues.length === 0 ? (
          <div className="flex h-48 items-center justify-center">
            <p className="text-sm text-[var(--text-muted)]">No tasks in this sprint.</p>
          </div>
        ) : (
          <>
            <div>
              {issues.map((issue) => (
                <IssueRow key={issue.id} issue={issue} />
              ))}
            </div>
            <AssigneeBreakdown issues={issues} />
          </>
        )}
      </div>
    </div>

    {showCreate && (
      <CreateIssueModal
        projectKey={key}
        onClose={() => setShowCreate(false)}
        onCreated={(issue: Issue) => {
          setIssueCycle.mutate({ identifier: issue.identifier, cycleId })
        }}
      />
    )}

    {showComplete && (
      <CompleteSprintModal
        issues={issues}
        onConfirm={completeSprint}
        onClose={() => setShowComplete(false)}
        isPending={updatingCycle}
      />
    )}
    </>
  )
}
