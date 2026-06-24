import { differenceInCalendarDays } from 'date-fns'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/shared/lib/utils'
import type { ProjectHealthRow } from '@/shared/types/models'

// ─── Sprint health verdict ────────────────────────────────────────────────────

function sprintVerdict(
  donePct: number,
  start?: string | null,
  end?: string | null,
): { label: string; cls: string } | null {
  if (!start || !end) return null
  const total   = differenceInCalendarDays(new Date(end), new Date(start))
  if (total <= 0) return null
  const elapsed    = Math.min(total, Math.max(0, differenceInCalendarDays(new Date(), new Date(start))))
  const elapsedPct = (elapsed / total) * 100
  const delta      = donePct - elapsedPct
  if (delta >= -15) return { label: 'on track', cls: 'bg-emerald-500/10 text-emerald-400' }
  if (delta >= -35) return { label: 'behind',   cls: 'bg-amber-500/10  text-amber-400'   }
  return              { label: 'at risk',   cls: 'bg-red-500/10    text-red-400'     }
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function TeamHealthSkeleton() {
  return (
    <div className="animate-pulse">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border)]/50 last:border-0">
          <div className="h-5 w-10 rounded bg-[var(--surface-hover)]" />
          <div className="flex-1 space-y-1.5">
            <div className="h-2.5 w-28 rounded bg-[var(--surface-hover)]" />
            <div className="h-1.5 w-full rounded-full bg-[var(--surface-hover)]" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Single project sprint row ────────────────────────────────────────────────

function SprintRow({ row }: { row: ProjectHealthRow }) {
  const navigate = useNavigate()

  const donePct       = row.total_issues > 0 ? (row.done_issues / row.total_issues) * 100 : 0
  const inProgressPct = row.total_issues > 0 ? (row.in_progress_issues / row.total_issues) * 100 : 0

  const daysLeft = row.end_date
    ? Math.max(0, differenceInCalendarDays(new Date(row.end_date), new Date()))
    : null
  const isOverdue = row.end_date ? new Date() > new Date(row.end_date) : false
  const verdict   = row.cycle_id
    ? sprintVerdict(donePct, row.start_date, row.end_date)
    : null

  // No active sprint for this project
  if (!row.cycle_id) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-3 text-xs border-b border-[var(--border)]/50 last:border-0">
        <span
          className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest"
          style={{
            background: row.project_color ? `${row.project_color}1f` : 'var(--surface-hover)',
            color:      row.project_color ?? 'var(--text-muted)',
          }}
        >
          {row.project_key}
        </span>
        <span className="text-[var(--text-muted)] text-[11px]">No active sprint</span>
      </div>
    )
  }

  return (
    <button
      onClick={() => navigate(`/app/projects/${row.project_key}/cycles/${row.cycle_id}`)}
      className="group flex w-full flex-col gap-2 border-b border-[var(--border)]/50 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-hover)] last:border-0"
    >
      {/* Top row: key badge · name · verdict */}
      <div className="flex items-center justify-between w-full">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-widest"
            style={{
              background: row.project_color ? `${row.project_color}1f` : 'var(--surface-hover)',
              color:      row.project_color ?? 'var(--text-muted)',
            }}
          >
            {row.project_key}
          </span>
          <span className="truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
            {row.cycle_name}
          </span>
        </div>
        {verdict && (
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest', verdict.cls)}>
            {verdict.label}
          </span>
        )}
      </div>

      {/* Meta row: done/total · days left */}
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
        <span className="tracking-tight">{row.done_issues} of {row.total_issues} tasks completed</span>
        {daysLeft !== null && (
          <span className={cn('font-medium tabular-nums', isOverdue ? 'text-red-400' : 'text-[var(--text-secondary)]')}>
            {isOverdue ? 'Overdue' : `${daysLeft}d left`}
          </span>
        )}
      </div>

      {/* Progress bar: done (green) + in-progress (blue) */}
      <div className="flex h-1 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
        <div className="bg-emerald-500 transition-all duration-500" style={{ width: `${donePct}%` }} />
        <div className="bg-blue-500 transition-all duration-500" style={{ width: `${inProgressPct}%` }} />
      </div>
    </button>
  )
}

// ─── Public component ─────────────────────────────────────────────────────────

interface TeamHealthSectionProps {
  /** Pre-resolved rows from useDashboardStats() — no per-project hooks needed. */
  rows: ProjectHealthRow[]
  isLoading: boolean
}

export function TeamHealthSection({ rows, isLoading }: TeamHealthSectionProps) {
  if (isLoading) return <TeamHealthSkeleton />

  if (!rows.length) {
    return (
      <p className="px-4 py-10 text-center text-[11px] text-[var(--text-muted)]">No teams yet.</p>
    )
  }

  return (
    <div>
      {rows.map((row) => (
        <SprintRow key={row.project_id} row={row} />
      ))}
    </div>
  )
}
