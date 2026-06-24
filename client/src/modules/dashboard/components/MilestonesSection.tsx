import { differenceInCalendarDays } from 'date-fns'
import { useNavigate } from 'react-router-dom'
import { Target } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import type { ProjectHealthRow } from '@/shared/types/models'

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function MilestonesSkeleton() {
  return (
    <div className="animate-pulse">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex flex-col gap-1.5 px-4 py-3 border-b border-[var(--border)]/50 last:border-0">
          <div className="h-2.5 w-40 rounded bg-[var(--surface-hover)]" />
          <div className="h-1.5 w-full rounded-full bg-[var(--surface-hover)]" />
        </div>
      ))}
    </div>
  )
}

// ─── Single milestone row ─────────────────────────────────────────────────────

function MilestoneRow({ row }: { row: ProjectHealthRow }) {
  const navigate = useNavigate()

  if (!row.next_milestone_name || !row.next_milestone_date) return null

  const days    = differenceInCalendarDays(new Date(row.next_milestone_date), new Date())
  const overdue = days < 0
  const progress = row.next_milestone_progress ?? 0

  return (
    <button
      onClick={() =>
        row.next_milestone_id
          ? navigate(`/app/projects/${row.project_key}/epics/${row.next_milestone_id}`)
          : navigate(`/app/projects/${row.project_key}/epics`)
      }
      className="group flex w-full flex-col gap-2 border-b border-[var(--border)]/50 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-hover)] last:border-0"
    >
      {/* Top row: icon · name · project key · days badge */}
      <div className="flex items-center justify-between w-full">
        <div className="flex items-center gap-2 min-w-0">
          <Target
            size={12}
            className="shrink-0"
            style={{ color: row.project_color ?? 'var(--text-muted)' }}
          />
          <span className="truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
            {row.next_milestone_name}
          </span>
          <span
            className="shrink-0 font-mono text-[9px] uppercase tracking-widest text-[var(--text-muted)] bg-[var(--surface-hover)] px-1.5 py-0.5 rounded"
          >
            {row.project_key}
          </span>
        </div>
        <span
          className={cn(
            'shrink-0 text-[10px] font-semibold tabular-nums tracking-tight px-1.5 py-0.5 rounded',
            overdue
              ? 'bg-red-500/10 text-red-400'
              : 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
          )}
        >
          {overdue
            ? `${Math.abs(days)}d late`
            : days === 0
            ? 'today'
            : `${days}d left`}
        </span>
      </div>

      {/* Meta row: progress % */}
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span className="tracking-tight">{progress}% complete</span>
      </div>

      {/* Progress bar */}
      <div className="flex h-1 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
        <div
          className="bg-indigo-500 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
    </button>
  )
}

// ─── Public component ─────────────────────────────────────────────────────────

interface MilestonesSectionProps {
  /** Pre-resolved rows from useDashboardStats() — filters internally to rows with milestones. */
  rows: ProjectHealthRow[]
  isLoading: boolean
}

export function MilestonesSection({ rows, isLoading }: MilestonesSectionProps) {
  if (isLoading) return <MilestonesSkeleton />

  const withMilestone = rows.filter((r) => !!r.next_milestone_name)

  if (!withMilestone.length) {
    return (
      <p className="px-4 py-8 text-center text-[11px] text-[var(--text-muted)]">
        No upcoming milestones.
      </p>
    )
  }

  return (
    <div>
      {withMilestone.map((row) => (
        <MilestoneRow key={row.project_id} row={row} />
      ))}
    </div>
  )
}
