import { useState } from 'react'
import { Map, Plus, Calendar } from 'lucide-react'
import { useInitiatives, useCreateInitiative } from '../hooks/useRoadmap'
import { cn } from '@/shared/lib/utils'
import type { Initiative } from '../services/roadmapApi'
import { DatePicker } from '@/shared/components/ui/DatePicker'

const STATUS_COLORS: Record<string, string> = {
  planning: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
  active: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
  completed: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
}

const ZOOM_LEVELS = [
  { label: 'Quarter', months: 3 },
  { label: 'Half', months: 6 },
  { label: '3 Quarters', months: 9 },
  { label: 'Year', months: 12 },
] as const

function getTimelinePosition(
  startDate: string | null,
  endDate: string | null,
  viewStart: Date,
  viewEnd: Date,
) {
  const totalMs = viewEnd.getTime() - viewStart.getTime()
  const itemStart = startDate ? new Date(startDate) : viewStart
  const itemEnd = endDate ? new Date(endDate) : viewEnd
  const leftPct = Math.max(0, ((itemStart.getTime() - viewStart.getTime()) / totalMs) * 100)
  const widthPct = Math.min(
    100 - leftPct,
    ((itemEnd.getTime() - itemStart.getTime()) / totalMs) * 100,
  )
  return { leftPct, widthPct: Math.max(widthPct, 3) }
}

// Time-based health: the only signal derivable purely from dates
function initiativeHealth(initiative: Initiative): { label: string; cls: string } {
  const now = new Date()
  if (initiative.status === 'completed') {
    return { label: 'completed', cls: STATUS_COLORS.completed }
  }
  if (initiative.end_date && new Date(initiative.end_date) < now) {
    return { label: 'overdue', cls: 'bg-red-500/20 text-red-400 border-red-500/30' }
  }
  if (initiative.status === 'active' && initiative.start_date && initiative.end_date) {
    const start = new Date(initiative.start_date).getTime()
    const end = new Date(initiative.end_date).getTime()
    const elapsed = (now.getTime() - start) / Math.max(1, end - start)
    if (elapsed > 0.75) {
      return { label: 'ending soon', cls: 'bg-amber-500/20 text-amber-500 border-amber-500/30' }
    }
  }
  return { label: initiative.status, cls: STATUS_COLORS[initiative.status] }
}

export function RoadmapPage() {
  const { data: initiatives = [], isLoading } = useInitiatives()
  const createInitiative = useCreateInitiative()
  const [showCreate, setShowCreate] = useState(false)
  const [zoomMonths, setZoomMonths] = useState<number>(9)
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [color, setColor] = useState('#6366F1')

  // View window: start of current quarter + zoom length
  const now = new Date()
  const viewStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
  const viewEnd = new Date(viewStart.getFullYear(), viewStart.getMonth() + zoomMonths, 0)
  const totalMs = viewEnd.getTime() - viewStart.getTime()

  // Header segments: months when zoomed in, quarters when zoomed out
  const segments: { label: string; left: string }[] = []
  if (zoomMonths <= 6) {
    for (let m = 0; m < zoomMonths; m++) {
      const mStart = new Date(viewStart.getFullYear(), viewStart.getMonth() + m, 1)
      const leftPct = ((mStart.getTime() - viewStart.getTime()) / totalMs) * 100
      segments.push({
        label: mStart.toLocaleDateString(undefined, { month: 'short' }),
        left: `${leftPct}%`,
      })
    }
  } else {
    for (let q = 0; q < zoomMonths / 3; q++) {
      const qStart = new Date(viewStart.getFullYear(), viewStart.getMonth() + q * 3, 1)
      const leftPct = ((qStart.getTime() - viewStart.getTime()) / totalMs) * 100
      segments.push({
        label: `Q${Math.floor(qStart.getMonth() / 3) + 1} ${qStart.getFullYear()}`,
        left: `${leftPct}%`,
      })
    }
  }

  const todayPct = ((now.getTime() - viewStart.getTime()) / totalMs) * 100
  const todayVisible = todayPct >= 0 && todayPct <= 100

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name) return
    await createInitiative.mutateAsync({
      name,
      start_date: startDate || null,
      end_date: endDate || null,
      color,
    })
    setName('')
    setStartDate('')
    setEndDate('')
    setColor('#6366F1')
    setShowCreate(false)
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[var(--text-muted)]">
        Loading roadmap...
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
        <div className="flex items-center gap-2">
          <Map size={18} className="text-[var(--text-muted)]" />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Roadmap</h1>
          {initiatives.length > 0 && (
            <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
              {initiatives.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {/* Zoom switcher */}
          <div className="flex items-center rounded-lg border border-[var(--border)] p-0.5">
            {ZOOM_LEVELS.map((z) => (
              <button
                key={z.months}
                onClick={() => setZoomMonths(z.months)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                  zoomMonths === z.months
                    ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {z.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowCreate(v => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus size={13} /> New initiative
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="border-b border-[var(--border)] px-6 py-4">
          <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
            <div className="min-w-40 flex-1">
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Initiative name</label>
              <input
                autoFocus
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                placeholder="e.g. Platform v2"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Start</label>
              <DatePicker value={startDate} onChange={setStartDate} placeholder="Pick start date" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">End</label>
              <DatePicker value={endDate} onChange={setEndDate} placeholder="Pick end date" />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-3 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createInitiative.isPending}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {createInitiative.isPending ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {initiatives.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
          <Calendar size={36} className="mb-3 text-[var(--text-muted)]/30" />
          <p className="text-sm font-medium text-[var(--text-primary)]">No initiatives yet</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create initiatives to plan your roadmap.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-auto px-6 py-4">
          {/* Segment headers */}
          <div className="relative mb-2 ml-48 h-6">
            {segments.map(s => (
              <span
                key={s.label}
                className="absolute text-[11px] font-medium text-[var(--text-muted)]"
                style={{ left: s.left }}
              >
                {s.label}
              </span>
            ))}
          </div>

          {/* Initiative rows */}
          <div className="relative">
            {initiatives.map((initiative: Initiative) => {
              const pos = getTimelinePosition(
                initiative.start_date,
                initiative.end_date,
                viewStart,
                viewEnd,
              )
              const health = initiativeHealth(initiative)

              // Time-elapsed fill inside the bar (work progress isn't tracked
              // on initiatives, so show how much of the window has passed)
              let elapsedPct = 0
              if (initiative.start_date && initiative.end_date) {
                const s = new Date(initiative.start_date).getTime()
                const e = new Date(initiative.end_date).getTime()
                elapsedPct = Math.min(100, Math.max(0, ((now.getTime() - s) / Math.max(1, e - s)) * 100))
              }

              return (
                <div key={initiative.id} className="group mb-3 flex items-center gap-4">
                  {/* Label */}
                  <div className="flex w-48 shrink-0 items-center gap-2">
                    <div
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: initiative.color }}
                    />
                    <span className="truncate text-sm text-[var(--text-primary)]">
                      {initiative.name}
                    </span>
                  </div>
                  {/* Timeline bar */}
                  <div className="relative h-8 flex-1 rounded-lg bg-[var(--surface)]">
                    {/* Segment dividers */}
                    {segments.map((s, i) =>
                      i > 0 ? (
                        <div
                          key={s.label}
                          className="absolute bottom-0 top-0 w-px bg-[var(--border)]"
                          style={{ left: s.left }}
                        />
                      ) : null,
                    )}
                    {/* Today marker */}
                    {todayVisible && (
                      <div
                        className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-[var(--accent)]"
                        style={{ left: `${todayPct}%` }}
                      />
                    )}
                    {/* Initiative bar */}
                    <div
                      className="absolute bottom-1 top-1 flex items-center overflow-hidden rounded-md px-2"
                      title={
                        initiative.start_date && initiative.end_date
                          ? `${initiative.start_date} → ${initiative.end_date} · ${Math.round(elapsedPct)}% of timeframe elapsed`
                          : initiative.name
                      }
                      style={{
                        left: `${pos.leftPct}%`,
                        width: `${pos.widthPct}%`,
                        backgroundColor: initiative.color + '26',
                        borderLeft: `3px solid ${initiative.color}`,
                      }}
                    >
                      {/* Elapsed-time fill */}
                      {elapsedPct > 0 && initiative.status !== 'completed' && (
                        <div
                          className="absolute bottom-0 left-0 top-0"
                          style={{ width: `${elapsedPct}%`, backgroundColor: initiative.color + '33' }}
                        />
                      )}
                      <span
                        className="relative truncate text-[11px] font-medium"
                        style={{ color: initiative.color }}
                      >
                        {initiative.epic_count > 0 ? `${initiative.epic_count} epics` : ''}
                      </span>
                    </div>
                  </div>
                  {/* Health badge */}
                  <span
                    className={cn(
                      'w-[5.5rem] shrink-0 rounded-full border px-2 py-0.5 text-center text-[10px] font-medium',
                      health.cls,
                    )}
                  >
                    {health.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
