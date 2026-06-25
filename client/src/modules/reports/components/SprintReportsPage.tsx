import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, BarChart3, GitMerge, TrendingDown } from 'lucide-react'
import { useBurndown, useVelocity, useFlow } from '../hooks/useReports'
import { BurndownChart } from './BurndownChart'
import { VelocityChart } from './VelocityChart'
import { CFDChart } from './CFDChart'

export function SprintReportsPage() {
  const { key = '', cycleId = '' } = useParams<{ key: string; cycleId: string }>()
  const { data: burndown = [], isLoading: loadingBurndown } = useBurndown(key, cycleId)
  const { data: velocity = [], isLoading: loadingVelocity } = useVelocity(key)
  const { data: flowData = [], isLoading: flowLoading } = useFlow(key)

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center gap-3">
        <Link
          to={`/app/projects/${key}/cycles/${cycleId}`}
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
        >
          <ArrowLeft size={16} />
        </Link>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Sprint Reports</h1>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <TrendingDown size={16} className="text-[var(--text-muted)]" />
          <h2 className="font-medium text-[var(--text-primary)]">Burndown Chart</h2>
        </div>
        {loadingBurndown ? (
          <div className="flex h-48 items-center justify-center text-sm text-[var(--text-muted)]">
            Loading...
          </div>
        ) : (
          <BurndownChart data={burndown} />
        )}
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 size={16} className="text-[var(--text-muted)]" />
          <h2 className="font-medium text-[var(--text-primary)]">Velocity (Last 10 Sprints)</h2>
        </div>
        {loadingVelocity ? (
          <div className="flex h-48 items-center justify-center text-sm text-[var(--text-muted)]">
            Loading...
          </div>
        ) : (
          <VelocityChart data={velocity} />
        )}
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <GitMerge size={16} className="text-[var(--text-muted)]" />
          <h2 className="font-medium text-[var(--text-primary)]">Cumulative Flow</h2>
        </div>
        {flowLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-[var(--surface-hover)]" />
        ) : (
          <CFDChart data={flowData} />
        )}
      </div>
    </div>
  )
}
