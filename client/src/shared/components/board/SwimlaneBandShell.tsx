import { ChevronDown, ChevronRight } from 'lucide-react'
import { pad2 } from './boardConfig'
import type { BoardColumnDef } from './types'

/**
 * The collapsible swimlane band — a full-width header strip (chevron, optional
 * avatar, label, count, points, per-column count chips) plus a `children` slot
 * for the column grid. State (`collapsed`/`onToggle`) is owned by each board so
 * the Teams board can keep its localStorage persistence.
 */
export function SwimlaneBandShell({
  label,
  count,
  totalPts,
  columns,
  columnCounts,
  collapsed,
  onToggle,
  avatar,
  width,
  children,
}: {
  label: string
  count: number
  totalPts: number
  columns: BoardColumnDef[]
  columnCounts: Record<string, number>
  collapsed: boolean
  onToggle: () => void
  avatar?: React.ReactNode
  width: number
  children: React.ReactNode
}) {
  return (
    <div className="border-b border-[var(--border)]" style={{ width }}>
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-2.5 bg-[var(--surface)] px-6 py-2.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
      >
        <span className="text-[var(--text-muted)]">
          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </span>
        {avatar}
        <span className="text-[13px] font-semibold text-[var(--text-primary)]">{label}</span>
        <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
          {count}
        </span>
        {totalPts > 0 && <span className="text-[11px] text-[var(--text-muted)]">{totalPts} pts</span>}
        <div className="ml-auto flex items-center gap-3">
          {columns.map(col => {
            const c = columnCounts[col.id] ?? 0
            if (!c) return null
            return (
              <span key={col.id} className="flex items-center gap-1 text-[11px] font-medium" style={{ color: col.color }}>
                {col.icon}<span>{pad2(c)}</span>
              </span>
            )
          })}
        </div>
      </button>
      {!collapsed && children}
    </div>
  )
}
