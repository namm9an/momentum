import * as Radix from '@radix-ui/react-dropdown-menu'
import { type ReactNode } from 'react'
import { cn } from '@/shared/lib/utils'

function DropdownMenu({ children }: { children: ReactNode }) {
  return <Radix.Root>{children}</Radix.Root>
}

function Trigger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Radix.Trigger asChild>
      <div className={className}>{children}</div>
    </Radix.Trigger>
  )
}

function Content({
  children,
  className,
  align = 'left',
}: {
  children: ReactNode
  className?: string
  align?: 'left' | 'right'
}) {
  return (
    <Radix.Portal>
      <Radix.Content
        align={align === 'right' ? 'end' : 'start'}
        sideOffset={4}
        className={cn(
          'z-50 min-w-[160px] rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg',
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
          'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          'data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          'duration-100',
          className,
        )}
      >
        {children}
      </Radix.Content>
    </Radix.Portal>
  )
}

function Item({
  children,
  onClick,
  className,
  destructive,
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  className?: string
  destructive?: boolean
  disabled?: boolean
}) {
  return (
    <Radix.Item
      disabled={disabled}
      onSelect={onClick}
      className={cn(
        'flex w-full cursor-default items-center gap-2 px-3 py-1.5 text-left text-sm outline-none transition-colors',
        destructive
          ? 'text-red-500 data-[highlighted]:bg-red-50'
          : 'text-[var(--text-primary)] data-[highlighted]:bg-[var(--surface-hover)]',
        disabled && 'pointer-events-none opacity-40',
        className,
      )}
    >
      {children}
    </Radix.Item>
  )
}

function Separator() {
  return <Radix.Separator className="my-1 border-t border-[var(--border)]" />
}

DropdownMenu.Trigger = Trigger
DropdownMenu.Content = Content
DropdownMenu.Item = Item
DropdownMenu.Separator = Separator

export { DropdownMenu }
