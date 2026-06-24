import { forwardRef } from 'react'
import { AlertCircle, CalendarDays } from 'lucide-react'
import { format, isToday, isPast, parseISO } from 'date-fns'
import { Avatar } from '@/shared/components/ui/Avatar'
import { Tooltip } from '@/shared/components/ui/Tooltip'
import { cn } from '@/shared/lib/utils'
import type { Issue } from '@/shared/types/models'
import { PRIORITY_COLOR, PRIORITY_ICON, STATUS_COLOR, STATUS_ICON } from './boardConfig'

type CardDensity = 'comfortable' | 'compact'

interface TaskCardContentProps extends React.HTMLAttributes<HTMLDivElement> {
  issue: Issue
  density?: CardDensity
  /** Teams-only: a selection checkbox rendered before the identifier. */
  topLeftSlot?: React.ReactNode
  /** Teams-only: favorite + delete controls rendered at the top-right. */
  topRightSlot?: React.ReactNode
  /** Show the "blocked" indicator next to the identifier. */
  showBlocked?: boolean
  /** Show the sub-issue progress bar at the bottom. */
  showSubProgress?: boolean
}

const ROOT_CLS =
  'group relative rounded-lg border border-[var(--border)] bg-[var(--surface-raised,var(--surface))] p-3 transition-all hover:-translate-y-px hover:border-zinc-600 hover:shadow-md'

/**
 * The single presentational task card used by BOTH the My Tasks board and the
 * Teams board. Behaviour (click-to-open, drag) is supplied by the wrapper via
 * spread props (onClick / dnd-kit listeners) and a forwarded ref.
 */
export const TaskCardContent = forwardRef<HTMLDivElement, TaskCardContentProps>(
  function TaskCardContent(
    { issue, density = 'comfortable', topLeftSlot, topRightSlot, showBlocked, showSubProgress, className, ...rest },
    ref,
  ) {
    const priorityColor = PRIORITY_COLOR[issue.priority ?? 'none']
    const compact = density === 'compact'

    const dueCls = issue.due_date
      ? isPast(parseISO(issue.due_date)) && !isToday(parseISO(issue.due_date))
        ? 'text-red-500'
        : isToday(parseISO(issue.due_date)) ? 'text-orange-400' : 'text-[var(--text-muted)]'
      : ''

    const subTotal = issue.sub_issue_count ?? 0
    const subDone = issue.completed_sub_issue_count ?? 0

    return (
      <div ref={ref} className={cn(ROOT_CLS, className)} {...rest}>
        {priorityColor !== 'transparent' && (
          <div className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full" style={{ backgroundColor: priorityColor }} />
        )}

        <div className="mb-1.5 flex items-center justify-between pl-1">
          <span className="flex min-w-0 items-center gap-1.5">
            {topLeftSlot}
            <span style={{ color: STATUS_COLOR[issue.status] }}>{STATUS_ICON[issue.status]}</span>
            <span className="font-mono text-[10px] font-medium text-[var(--text-muted)]">{issue.identifier}</span>
            {showBlocked && <AlertCircle size={11} className="shrink-0 text-red-500" />}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {issue.project_key && (
              <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {issue.project_key}
              </span>
            )}
            {topRightSlot}
          </span>
        </div>

        <p className="mb-2.5 pl-1 text-[12px] font-medium leading-snug text-[var(--text-primary)] line-clamp-2">
          {issue.title}
        </p>

        {!compact && issue.labels && issue.labels.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-1 pl-1">
            {issue.labels.slice(0, 2).map(label => (
              <span
                key={label.id}
                className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: label.color + '22', color: label.color, border: `1px solid ${label.color}44` }}
              >
                {label.name}
              </span>
            ))}
            {issue.labels.length > 2 && (
              <Tooltip content={issue.labels.slice(2).map(l => l.name).join(', ')}>
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                  +{issue.labels.length - 2}
                </span>
              </Tooltip>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pl-1">
          <div className="flex items-center gap-2">
            <span className="flex items-center">{PRIORITY_ICON[issue.priority ?? 'none']}</span>
            {issue.due_date && (
              <span className={cn('flex items-center gap-1 text-[10px]', dueCls)}>
                <CalendarDays size={10} />
                {isToday(parseISO(issue.due_date)) ? 'Today' : isPast(parseISO(issue.due_date)) ? 'Overdue' : format(parseISO(issue.due_date), 'MMM d')}
              </span>
            )}
            {issue.estimate != null && (
              <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                {issue.estimate}
              </span>
            )}
          </div>
          {issue.assignee && (
            <Avatar
              src={issue.assignee.avatar_url}
              name={issue.assignee.full_name ?? issue.assignee.email}
              size="sm"
              className="ring-1 ring-[var(--border)]"
            />
          )}
        </div>

        {showSubProgress && !compact && subTotal > 0 && (
          <div className="mt-2 pl-1">
            <div className="flex h-1 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <div className="bg-[var(--accent)] transition-all" style={{ width: `${(subDone / subTotal) * 100}%` }} />
            </div>
          </div>
        )}
      </div>
    )
  },
)
