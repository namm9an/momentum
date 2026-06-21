import * as Radix from '@radix-ui/react-scroll-area'
import { cn } from '@/shared/lib/utils'

interface ScrollAreaProps extends React.ComponentPropsWithoutRef<typeof Radix.Root> {
  className?: string
  viewportClassName?: string
}

function ScrollArea({ className, viewportClassName, children, ...props }: ScrollAreaProps) {
  return (
    <Radix.Root className={cn('relative overflow-hidden', className)} {...props}>
      <Radix.Viewport className={cn('h-full w-full rounded-[inherit]', viewportClassName)}>
        {children}
      </Radix.Viewport>
      <Radix.Scrollbar
        orientation="vertical"
        className="flex w-1.5 touch-none select-none p-px transition-colors"
      >
        <Radix.Thumb className="relative flex-1 rounded-full bg-[var(--border)]" />
      </Radix.Scrollbar>
      <Radix.Scrollbar
        orientation="horizontal"
        className="flex h-1.5 touch-none select-none flex-col p-px transition-colors"
      >
        <Radix.Thumb className="relative flex-1 rounded-full bg-[var(--border)]" />
      </Radix.Scrollbar>
      <Radix.Corner />
    </Radix.Root>
  )
}

export { ScrollArea }
