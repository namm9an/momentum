import { Inbox } from 'lucide-react'

/**
 * Empty status-column cell.
 * - `inBand` (inside a swimlane band): a quiet spacer, so N bands × M columns
 *   don't paint a wall of empty-state illustrations.
 * - otherwise (None mode / flat board): the full "No items available" state.
 */
export function EmptyColumn({ inBand = false }: { inBand?: boolean }) {
  if (inBand) return <div className="min-h-[48px]" />
  return (
    <div className="flex min-h-[140px] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border)] px-4 py-8 text-center">
      <Inbox size={22} className="text-[var(--text-muted)] opacity-30" />
      <p className="mt-2 text-[11px] font-semibold text-[var(--text-muted)]">No items available</p>
      <p className="mt-0.5 text-[10px] text-[var(--text-muted)] opacity-70">Nothing in this status</p>
    </div>
  )
}
