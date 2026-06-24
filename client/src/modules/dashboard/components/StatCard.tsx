import { cn } from '@/shared/lib/utils'

interface StatCardProps {
  label: string
  value: number | undefined
  isLoading?: boolean
  accentColor?: 'blue' | 'amber' | 'green' | 'red' | 'default'
}

const accentMap: Record<string, string> = {
  blue: 'border-l-blue-500',
  amber: 'border-l-amber-400',
  green: 'border-l-green-500',
  red: 'border-l-red-500',
  default: 'border-l-[var(--border)]',
}

const valueColorMap: Record<string, string> = {
  blue: 'text-blue-400',
  amber: 'text-amber-400',
  green: 'text-green-400',
  red: 'text-red-400',
  default: 'text-[var(--text-primary)]',
}

export function StatCard({ label, value, isLoading, accentColor = 'default' }: StatCardProps) {
  const borderClass = accentMap[accentColor] ?? accentMap.default
  const valueClass = valueColorMap[accentColor] ?? valueColorMap.default

  return (
    <div
      className={cn(
        'rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 border-l-2',
        borderClass,
      )}
    >
      <p className="text-[11px] font-medium uppercase tracking-widest text-[var(--text-muted)]">
        {label}
      </p>
      <div className="mt-2">
        {isLoading ? (
          <div className="h-9 w-14 animate-pulse rounded bg-[var(--surface-hover)]" />
        ) : (
          <span className={cn('text-3xl font-bold tabular-nums', valueClass)}>
            {value ?? 0}
          </span>
        )}
      </div>
    </div>
  )
}
