import { cn } from '@/shared/lib/utils'

interface SkeletonProps {
  className?: string
}

function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        'animate-shimmer rounded-md',
        className
      )}
    />
  )
}

export { Skeleton }
