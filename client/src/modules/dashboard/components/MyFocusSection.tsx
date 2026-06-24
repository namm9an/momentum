import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, isBefore, isToday, startOfDay } from 'date-fns'
import { AlertCircle, GitCommitHorizontal, SignalHigh, SignalLow, SignalMedium } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { issueApi } from '@/modules/issue/services/issueApi'
import { useUiStore } from '@/shared/stores/uiStore'
import { Avatar } from '@/shared/components/ui/Avatar'
import type { Issue } from '@/shared/types/models'

// ─── Priority icon ────────────────────────────────────────────────────────────

function PriorityIcon({ priority }: { priority: string }) {
  switch (priority) {
    case 'urgent':
      return <AlertCircle size={12} className="text-red-500 shrink-0" />
    case 'high':
      return <SignalHigh size={12} className="text-orange-500 shrink-0" />
    case 'medium':
      return <SignalMedium size={12} className="text-amber-400 shrink-0" />
    case 'low':
      return <SignalLow size={12} className="text-blue-400 shrink-0" />
    default:
      return <GitCommitHorizontal size={12} className="text-[var(--text-muted)] shrink-0" />
  }
}

// ─── Status dot ───────────────────────────────────────────────────────────────

function StatusDot({ status }: { status: string }) {
  const colorMap: Record<string, string> = {
    backlog:     'text-[var(--text-muted)]',
    todo:        'text-[var(--text-muted)]',
    in_progress: 'text-blue-400',
    in_review:   'text-violet-400',
    done:        'text-emerald-500',
    cancelled:   'text-[var(--text-muted)]',
  }
  return (
    <span
      className={cn(
        'inline-block h-[7px] w-[7px] shrink-0 rounded-full bg-current',
        colorMap[status] ?? 'text-[var(--text-muted)]',
      )}
    />
  )
}

// ─── Due date chip ────────────────────────────────────────────────────────────

function DueChip({ dueDate }: { dueDate: string }) {
  const isOverdue = isBefore(new Date(dueDate), startOfDay(new Date()))
  const isTodayDue = isToday(new Date(dueDate))
  const formatted = format(new Date(dueDate), 'MMM d')
  return (
    <span
      className={cn(
        'shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded tracking-tight',
        isOverdue
          ? 'bg-red-500/10 text-red-400'
          : isTodayDue
          ? 'bg-amber-500/10 text-amber-400'
          : 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
      )}
    >
      {formatted}
    </span>
  )
}

// ─── Single issue row ─────────────────────────────────────────────────────────

function FocusRow({ issue, onClick }: { issue: Issue; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 px-4 py-1.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
    >
      <StatusDot status={issue.status} />
      <span className="shrink-0 font-mono text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-colors">
        {issue.identifier}
      </span>
      <span className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text-primary)]">
        {issue.title}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        {issue.due_date && <DueChip dueDate={issue.due_date} />}
        {issue.assignee && (
          <Avatar
            src={issue.assignee.avatar_url}
            name={issue.assignee.full_name || issue.assignee.email}
            size="sm"
          />
        )}
        <PriorityIcon priority={issue.priority} />
      </div>
    </button>
  )
}

// ─── Group header ─────────────────────────────────────────────────────────────

function FocusGroup({
  title,
  count,
  tone,
  children,
}: {
  title: string
  count: number
  tone?: 'danger' | 'warning' | 'default'
  children: React.ReactNode
}) {
  if (count === 0) return null
  return (
    <div>
      <p
        className={cn(
          'px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-widest',
          tone === 'danger'
            ? 'text-red-400'
            : tone === 'warning'
            ? 'text-amber-400'
            : 'text-[var(--text-muted)]',
        )}
      >
        {title} · {count}
      </p>
      <div>{children}</div>
    </div>
  )
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function FocusSkeleton() {
  return (
    <div className="animate-pulse pb-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-2.5 px-4 py-2">
          <div className="h-2 w-2 rounded-full bg-[var(--surface-hover)]" />
          <div className="h-2.5 w-10 rounded bg-[var(--surface-hover)]" />
          <div
            className="h-2.5 rounded bg-[var(--surface-hover)]"
            style={{ width: `${40 + (i * 11) % 40}%` }}
          />
        </div>
      ))}
    </div>
  )
}

// ─── Public component ─────────────────────────────────────────────────────────

const FOCUS_PAGE_SIZE = 8

interface MyFocusSectionProps {
  workspaceSlug: string
  onCountChange?: (n: number) => void
}

export function MyFocusSection({ workspaceSlug, onCountChange }: MyFocusSectionProps) {
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const [showAll, setShowAll] = useState(false)

  const { data: issues, isLoading } = useQuery({
    queryKey: ['issues', 'mine', workspaceSlug],
    queryFn:  () => issueApi.myIssues({ ordering: '-updated_at' }),
    enabled:  !!workspaceSlug,
  })

  const open    = (issues ?? []).filter((i) => i.status !== 'done' && i.status !== 'cancelled')
  const today   = startOfDay(new Date())
  const overdue  = open.filter((i) => i.due_date && isBefore(new Date(i.due_date), today))
  const dueToday = open.filter((i) => i.due_date && isToday(new Date(i.due_date)))
  const inFocus  = new Set([...overdue, ...dueToday].map((i) => i.id))
  const recentAll = open.filter((i) => !inFocus.has(i.id))

  type Group = 'overdue' | 'dueToday' | 'recent'
  const allItems: { issue: Issue; group: Group }[] = [
    ...overdue.map((i)   => ({ issue: i, group: 'overdue'  as Group })),
    ...dueToday.map((i)  => ({ issue: i, group: 'dueToday' as Group })),
    ...recentAll.map((i) => ({ issue: i, group: 'recent'   as Group })),
  ]

  const totalCount = allItems.length

  useEffect(() => {
    if (!isLoading) onCountChange?.(totalCount)
  }, [totalCount, isLoading, onCountChange])

  if (isLoading) return <FocusSkeleton />

  if (overdue.length === 0 && dueToday.length === 0 && recentAll.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 px-4 py-12 text-center">
        <p className="text-xs font-semibold text-[var(--text-primary)]">All caught up!</p>
        <p className="text-[11px] text-[var(--text-muted)]">
          No active tasks are currently due or assigned.
        </p>
      </div>
    )
  }

  const visibleItems   = showAll ? allItems : allItems.slice(0, FOCUS_PAGE_SIZE)
  const hiddenCount    = totalCount - FOCUS_PAGE_SIZE
  const visibleOverdue  = visibleItems.filter((x) => x.group === 'overdue').map((x) => x.issue)
  const visibleDueToday = visibleItems.filter((x) => x.group === 'dueToday').map((x) => x.issue)
  const visibleRecent   = visibleItems.filter((x) => x.group === 'recent').map((x) => x.issue)

  const openRow = (i: Issue) => () => setActiveIssueId(i.identifier)

  return (
    <div className="pb-2">
      <FocusGroup title="Overdue" count={overdue.length} tone="danger">
        {visibleOverdue.map((i) => <FocusRow key={i.id} issue={i} onClick={openRow(i)} />)}
      </FocusGroup>

      <FocusGroup title="Due Today" count={dueToday.length} tone="warning">
        {visibleDueToday.map((i) => <FocusRow key={i.id} issue={i} onClick={openRow(i)} />)}
      </FocusGroup>

      <FocusGroup title="Recently Updated" count={recentAll.length}>
        {visibleRecent.map((i) => <FocusRow key={i.id} issue={i} onClick={openRow(i)} />)}
      </FocusGroup>

      {!showAll && hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-1 w-full px-4 py-2 text-center text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-hover)] transition-colors"
        >
          Show {hiddenCount} more tasks
        </button>
      )}
    </div>
  )
}
