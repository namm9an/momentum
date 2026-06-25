import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { format, differenceInDays, parseISO } from 'date-fns'
import { TrendingDown, BarChart3, GitMerge, Zap, Activity, AlertCircle } from 'lucide-react'
import { useBurndown, useVelocity, useFlow } from '../hooks/useReports'
import { BurndownChart } from './BurndownChart'
import { VelocityChart } from './VelocityChart'
import { CFDChart } from './CFDChart'
import { StatusChart } from '@/modules/dashboard/components/StatusChart'
import { useActiveCycle } from '@/modules/cycle/hooks/useCycles'
import { useDashboardStats } from '@/modules/dashboard/hooks/useDashboardStats'
import type { BurndownPoint, VelocityPoint, FlowDataPoint } from '../services/reportsApi'
import type { Cycle } from '@/modules/cycle/services/cycleApi'

// ── Live fallback computations ────────────────────────────────────────────────
// When the backend has no historical snapshot rows yet, approximate from current
// issue state so charts are never blank on a brand-new project.

function buildBurndownFallback(
  cycle: Cycle,
  statusCounts: Record<string, number>,
): BurndownPoint[] {
  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0)
  if (total === 0) return []
  const done = (statusCounts.done ?? 0) + (statusCounts.cancelled ?? 0)
  const start = parseISO(cycle.start_date)
  const end = parseISO(cycle.end_date)
  const today = new Date()
  const totalDays = Math.max(1, differenceInDays(end, start))
  const elapsed = Math.min(totalDays, Math.max(0, differenceInDays(today, start)))
  const idealRate = total / totalDays
  return [
    {
      date: format(start, 'yyyy-MM-dd'),
      total_points: total,
      completed_points: 0,
      remaining_points: total,
      ideal_remaining: total,
    },
    {
      date: format(today, 'yyyy-MM-dd'),
      total_points: total,
      completed_points: done,
      remaining_points: total - done,
      ideal_remaining: Math.max(0, Math.round(total - idealRate * elapsed)),
    },
  ]
}

function buildVelocityFallback(
  cycle: Cycle,
  statusCounts: Record<string, number>,
): VelocityPoint[] {
  const done = statusCounts.done ?? 0
  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0)
  if (total === 0) return []
  return [{
    cycle_id: cycle.id,
    cycle_name: cycle.name,
    start_date: cycle.start_date,
    end_date: cycle.end_date,
    completed_points: done,
    total_points: total,
    completed_issues: done,
    total_issues: total,
  }]
}

function buildCFDFallback(statusCounts: Record<string, number>): FlowDataPoint[] {
  const today = format(new Date(), 'yyyy-MM-dd')
  return Object.entries(statusCounts)
    .filter(([, count]) => count > 0)
    .map(([state_name, count]) => ({ date: today, state_name, count }))
}

// ── Primitives ────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex h-[200px] items-center justify-center">
      <div className="h-3 w-3 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" />
    </div>
  )
}

function EmptyState({ icon, message }: { icon: ReactNode; message: string }) {
  return (
    <div className="flex h-[200px] flex-col items-center justify-center gap-2">
      <span className="opacity-20 text-[var(--text-muted)]">{icon}</span>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
        {message}
      </p>
    </div>
  )
}

// ── Chart card ────────────────────────────────────────────────────────────────

interface ChartCardProps {
  icon: ReactNode
  label: string
  subtitle?: string
  accent: string
  delay?: number
  children: ReactNode
}

function ChartCard({ icon, label, subtitle, accent, delay = 0, children }: ChartCardProps) {
  return (
    <div
      className="card-premium flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-1 duration-300"
      style={{ animationDelay: `${delay}ms`, animationFillMode: 'both' }}
    >
      {/* Per-chart accent stripe */}
      <div className="h-[2px] w-full shrink-0" style={{ background: accent }} />

      {/* Card header */}
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
        <span style={{ color: accent }}>{icon}</span>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
          {label}
        </p>
        {subtitle && (
          <span className="ml-0.5 truncate text-[10px] text-[var(--text-muted)] opacity-50">
            · {subtitle}
          </span>
        )}
      </div>

      <div className="flex-1 px-2 py-3">{children}</div>
    </div>
  )
}

// ── Stat chip ─────────────────────────────────────────────────────────────────

function StatChip({
  value,
  label,
  accent,
}: {
  value: number | string
  label: string
  accent?: string
}) {
  return (
    <div className="flex items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1">
      <span
        className="text-[12px] font-bold tabular-nums"
        style={{ color: accent ?? 'var(--text-primary)' }}
      >
        {value}
      </span>
      <span className="text-[9px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
        {label}
      </span>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function InsightsPage() {
  const { key = '' } = useParams<{ key: string }>()

  const { data: activeCycle, isLoading: loadingCycle } = useActiveCycle(key)
  const cycleId = activeCycle?.id ?? ''

  const { data: burndownRaw = [], isLoading: loadingBurndown } = useBurndown(key, cycleId)
  const { data: velocityRaw = [], isLoading: loadingVelocity } = useVelocity(key)
  const { data: flowRaw = [], isLoading: loadingFlow } = useFlow(key)
  const { data: stats, isLoading: loadingStats } = useDashboardStats(key || undefined)

  const statusCounts = stats?.issue_counts_by_status ?? {}
  const openCount = stats?.open_issues ?? 0
  const overdueCount = stats?.overdue_count ?? 0
  const doneCount = statusCounts.done ?? 0

  // Fallback: derive approximate series from current issue state when no
  // historical snapshots exist yet (e.g. project was just created today).
  const burndown = useMemo<BurndownPoint[]>(() => {
    if (burndownRaw.length > 0) return burndownRaw
    if (!activeCycle || !stats) return []
    return buildBurndownFallback(activeCycle, statusCounts)
  }, [burndownRaw, activeCycle, stats, statusCounts])

  const velocity = useMemo<VelocityPoint[]>(() => {
    if (velocityRaw.length > 0) return velocityRaw
    if (!activeCycle || !stats) return []
    return buildVelocityFallback(activeCycle, statusCounts)
  }, [velocityRaw, activeCycle, stats, statusCounts])

  const flowData = useMemo<FlowDataPoint[]>(() => {
    if (flowRaw.length > 0) return flowRaw
    if (!stats) return []
    return buildCFDFallback(statusCounts)
  }, [flowRaw, stats, statusCounts])

  const sprintLabel = loadingCycle
    ? 'Loading…'
    : activeCycle
      ? activeCycle.name
      : 'No active sprint'

  return (
    <div className="flex h-full flex-col overflow-auto bg-[var(--background)]">

      {/* Header strip */}
      <div className="shrink-0 border-b border-[var(--border)] px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Activity size={13} className="text-[var(--accent)]" />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-primary)]">
              Insights
            </span>
            <span className="text-[10px] text-[var(--text-muted)]">{sprintLabel}</span>
          </div>

          {!loadingStats && (
            <div className="flex items-center gap-1.5">
              <StatChip value={openCount} label="open" />
              {overdueCount > 0 && (
                <StatChip value={overdueCount} label="overdue" accent="#ef4444" />
              )}
              {doneCount > 0 && (
                <StatChip value={doneCount} label="done" accent="#10b981" />
              )}
              {activeCycle && burndown.length > 0 && (
                <StatChip
                  value={burndown[burndown.length - 1]?.remaining_points ?? 0}
                  label="remaining"
                  accent="#6366f1"
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2-column chart grid */}
      <div className="grid flex-1 grid-cols-2 gap-3 p-4" style={{ alignContent: 'start' }}>

        {/* Sprint Burndown */}
        <ChartCard
          icon={<TrendingDown size={13} />}
          label="Sprint Burndown"
          subtitle={activeCycle?.name}
          accent="#6366f1"
          delay={40}
        >
          {loadingCycle || (cycleId && loadingBurndown) ? (
            <Spinner />
          ) : !cycleId ? (
            <EmptyState icon={<TrendingDown size={28} />} message="No active sprint" />
          ) : (
            <BurndownChart data={burndown} />
          )}
        </ChartCard>

        {/* Issue Distribution */}
        <ChartCard
          icon={<BarChart3 size={13} />}
          label="Task Distribution"
          subtitle="By status"
          accent="#06b6d4"
          delay={80}
        >
          <StatusChart counts={stats?.issue_counts_by_status} isLoading={loadingStats} />
        </ChartCard>

        {/* Velocity */}
        <ChartCard
          icon={<Zap size={13} />}
          label="Velocity"
          subtitle="Story points · sprints"
          accent="#10b981"
          delay={120}
        >
          {loadingVelocity ? (
            <Spinner />
          ) : velocity.length === 0 ? (
            <EmptyState icon={<Zap size={28} />} message="No sprint data" />
          ) : (
            <VelocityChart data={velocity} />
          )}
        </ChartCard>

        {/* Cumulative Flow */}
        <ChartCard
          icon={<GitMerge size={13} />}
          label="Cumulative Flow"
          subtitle="Tasks per state"
          accent="#f59e0b"
          delay={160}
        >
          {loadingFlow ? (
            <Spinner />
          ) : flowData.length === 0 ? (
            <EmptyState icon={<AlertCircle size={28} />} message="No task data" />
          ) : (
            <CFDChart data={flowData} />
          )}
        </ChartCard>

      </div>
    </div>
  )
}
