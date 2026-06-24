import { cn } from '@/shared/lib/utils'

interface SectionShellProps {
  title: string
  count?: number
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * Shared card shell for all dashboard sections.
 * Uses .card-premium — flat, shadow-free, 1px rgba border.
 */
export function SectionShell({ title, count, action, children, className }: SectionShellProps) {
  return (
    <div className={cn('card-premium flex flex-col overflow-hidden', className)}>
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
          {title}
          {count !== undefined && count > 0 && (
            <span className="rounded-full bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
              {count}
            </span>
          )}
        </h2>
        {action}
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  )
}
