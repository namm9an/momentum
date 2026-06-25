import { Link } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import type { Cycle } from '../services/cycleApi'
import { CycleProgressBar } from './CycleProgressBar'

const STATUS_CHIP: Record<string, string> = {
  active: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  upcoming: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  completed: 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
}

const STATUS_TOP_BORDER: Record<string, string> = {
  active: 'border-t-4 border-t-green-500',
  upcoming: 'border-t-4 border-t-blue-500',
  completed: 'border-t-4 border-t-gray-400/60',
}

interface HealthVerdict {
  label: string
  dotClass: string
  textClass: string
}

function getHealthVerdict(cycle: Cycle): HealthVerdict | null {
  if (cycle.status !== 'active') return null

  const start = new Date(cycle.start_date).getTime()
  const end = new Date(cycle.end_date).getTime()
  const now = Date.now()

  const elapsed = Math.min(1, Math.max(0, (now - start) / (end - start)))

  const counts = cycle.issue_counts_by_status ?? {}
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const done = total > 0 ? ((counts.done ?? 0) + (counts.cancelled ?? 0)) / total : 0

  const gap = elapsed - done

  if (gap > 0.2) {
    return { label: 'At risk', dotClass: 'bg-red-500', textClass: 'text-red-500' }
  }
  if (gap > 0.1) {
    return { label: 'Behind', dotClass: 'bg-amber-500', textClass: 'text-amber-500' }
  }
  return { label: 'On track', dotClass: 'bg-green-500', textClass: 'text-green-600 dark:text-green-400' }
}

interface Props {
  cycle: Cycle
  projectKey: string
  index?: number
}

export function CycleCard({ cycle, projectKey, index }: Props) {
  const health = getHealthVerdict(cycle)
  const isOverdue =
    cycle.status === 'active' &&
    cycle.end_date &&
    new Date(cycle.end_date).getTime() < Date.now()
  const topBorder = STATUS_TOP_BORDER[cycle.status] ?? ''

  return (
    <Link
      to={`/app/projects/${projectKey}/cycles/${cycle.id}`}
      className={`block animate-in fade-in slide-in-from-bottom-1 duration-200 fill-mode-both rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${topBorder}`}
      style={{ animationDelay: `${(index ?? 0) * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-medium text-[var(--text-primary)]">{cycle.name}</h3>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <CalendarDays size={12} />
            <span>{cycle.start_date}</span>
            <span>→</span>
            <span className={isOverdue ? 'text-red-500' : undefined}>{cycle.end_date}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CHIP[cycle.status] ?? ''}`}>
            {cycle.status}
          </span>
          {health && (
            <span className={`flex items-center gap-1 text-xs font-medium ${health.textClass}`}>
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${health.dotClass}`} />
              {health.label}
            </span>
          )}
        </div>
      </div>
      <div className="mt-4">
        <CycleProgressBar progress={cycle.progress} />
      </div>
    </Link>
  )
}
