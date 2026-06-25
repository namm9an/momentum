import { useState, useEffect } from 'react'
import { Tooltip } from '@/shared/components/ui/Tooltip'

interface Props {
  progress: number
  issueCounts?: Record<string, number>
  className?: string
}

export function CycleProgressBar({ progress, issueCounts, className = '' }: Props) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const id = setTimeout(() => setMounted(true), 50)
    return () => clearTimeout(id)
  }, [])

  const total = issueCounts ? Object.values(issueCounts).reduce((a, b) => a + b, 0) : 0
  const done = total > 0 ? ((issueCounts?.done ?? 0) + (issueCounts?.cancelled ?? 0)) / total * 100 : 0
  const inProgress = total > 0 ? ((issueCounts?.in_progress ?? 0) + (issueCounts?.in_review ?? 0)) / total * 100 : 0
  const displayProgress = issueCounts ? done : progress

  const doneCount = issueCounts?.done ?? 0
  const inProgressCount = (issueCounts?.in_progress ?? 0) + (issueCounts?.in_review ?? 0)
  const remainingCount = total > 0
    ? total - (issueCounts?.done ?? 0) - (issueCounts?.cancelled ?? 0) - (issueCounts?.in_progress ?? 0) - (issueCounts?.in_review ?? 0)
    : 0

  const tooltipContent = issueCounts
    ? `${doneCount} done · ${inProgressCount} in progress · ${remainingCount} remaining`
    : `${Math.round(displayProgress)}% complete`

  return (
    <div className={`space-y-1 ${className}`}>
      <Tooltip content={tooltipContent} delay={300}>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-hover)] cursor-default">
          {issueCounts && total > 0 ? (
            <>
              <div
                className="bg-green-500 transition-all duration-500"
                style={{ width: mounted ? `${done}%` : '0%' }}
              />
              <div
                className="bg-blue-400 transition-all duration-500"
                style={{ width: mounted ? `${inProgress}%` : '0%' }}
              />
            </>
          ) : (
            <div
              className="bg-green-500 transition-all duration-500"
              style={{ width: mounted ? `${displayProgress}%` : '0%' }}
            />
          )}
        </div>
      </Tooltip>
      <p className="text-xs text-[var(--text-muted)]">{Math.round(displayProgress)}% complete</p>
    </div>
  )
}
