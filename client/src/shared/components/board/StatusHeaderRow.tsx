import { BOARD_PX, COL_GAP, COL_W, computeBoardWidth } from './boardConfig'
import type { BoardColumnDef } from './types'

/** A single sticky status-column header cell. */
export function StatusColumnHeader({ column, count, pts }: { column: BoardColumnDef; count: number; pts: number }) {
  return (
    <div style={{ width: COL_W }} className="flex shrink-0 items-center gap-2 py-3">
      <span style={{ color: column.color }}>{column.icon}</span>
      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-primary)]">{column.name}</span>
      <span className="text-[11px] text-[var(--text-muted)]">({count})</span>
      {pts > 0 && <span className="ml-auto text-[11px] font-medium text-[var(--text-muted)]">{pts} pts</span>}
    </div>
  )
}

/**
 * The full sticky header row spanning the whole board width. Both boards build
 * the `counts` map (keyed by column id) from their own data — My Tasks groups by
 * IssueStatus, the Teams board by workflow_state_id — but the rendered row is
 * identical, guaranteeing the columns align with the cards below.
 */
export function StatusHeaderRow({
  columns,
  counts,
}: {
  columns: BoardColumnDef[]
  counts: Record<string, { count: number; pts: number }>
}) {
  return (
    <div
      className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--background)]"
      style={{ width: computeBoardWidth(columns.length) }}
    >
      <div className="flex" style={{ gap: COL_GAP, paddingLeft: BOARD_PX, paddingRight: BOARD_PX }}>
        {columns.map(col => {
          const c = counts[col.id] ?? { count: 0, pts: 0 }
          return <StatusColumnHeader key={col.id} column={col} count={c.count} pts={c.pts} />
        })}
      </div>
    </div>
  )
}
