import { useState } from 'react'
import {
  AlertCircle, ArrowUp, ArrowDown, Minus, MoreHorizontal, User, Check, Circle,
  CircleDot, Timer, CheckCircle2, XCircle, ChevronDown, ChevronRight
} from 'lucide-react'
import type { Issue } from '@/shared/types/models'
import { IssueStatus, IssuePriority } from '@/shared/types/enums'
import { useUpdateIssue, useQuickStatus } from '../hooks/useIssueMutations'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { Avatar } from '@/shared/components/ui/Avatar'
import { DatePicker } from '@/shared/components/ui/DatePicker'
import { useUiStore } from '@/shared/stores/uiStore'
import { cn } from '@/shared/lib/utils'

interface Props {
  issues: Issue[]
  showProject?: boolean
  groupBy?: 'status' | 'priority' | 'project'
}

const STATUS_ICONS: Record<string, React.ReactNode> = {
  backlog: <Circle size={13} className="text-[var(--text-muted)]" />,
  todo: <CircleDot size={13} className="text-gray-400" />,
  in_progress: <Timer size={13} className="text-amber-400" />,
  done: <CheckCircle2 size={13} className="text-emerald-500" />,
  cancelled: <XCircle size={13} className="text-red-400" />,
}

const PRIORITY_ICONS: Record<string, React.ReactNode> = {
  urgent: <AlertCircle size={13} className="text-red-500" />,
  high: <ArrowUp size={13} className="text-orange-400" />,
  medium: <Minus size={13} className="text-yellow-400" />,
  low: <ArrowDown size={13} className="text-blue-400" />,
  none: <MoreHorizontal size={13} className="text-[var(--text-muted)]" />,
}

const STATUS_ORDER = [
  IssueStatus.BACKLOG,
  IssueStatus.TODO,
  IssueStatus.IN_PROGRESS,
  IssueStatus.DONE,
  IssueStatus.CANCELLED,
]

const STATUS_LABEL: Record<string, string> = {
  backlog: 'Backlog',
  todo: 'Todo',
  in_progress: 'In Progress',
  done: 'Done',
  cancelled: 'Stopped',
}

const PRIORITY_ORDER = [
  IssuePriority.URGENT,
  IssuePriority.HIGH,
  IssuePriority.MEDIUM,
  IssuePriority.LOW,
  IssuePriority.NONE,
]

const PRIORITY_LABEL: Record<string, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'No priority',
}

function groupIssues(issues: Issue[], by: 'status' | 'priority' | 'project'): { key: string; label: string; icon: React.ReactNode; items: Issue[] }[] {
  if (by === 'status') {
    return STATUS_ORDER
      .map((s) => ({
        key: s,
        label: STATUS_LABEL[s] ?? s,
        icon: STATUS_ICONS[s],
        items: issues.filter((i) => i.status === s),
      }))
      .filter((g) => g.items.length > 0)
  }

  if (by === 'priority') {
    return PRIORITY_ORDER
      .map((p) => ({
        key: p,
        label: PRIORITY_LABEL[p] ?? p,
        icon: PRIORITY_ICONS[p],
        items: issues.filter((i) => i.priority === p),
      }))
      .filter((g) => g.items.length > 0)
  }

  // group by project
  const projectMap = new Map<string, Issue[]>()
  for (const issue of issues) {
    const key = issue.project_key ?? issue.identifier.replace(/-\d+$/, '')
    if (!projectMap.has(key)) projectMap.set(key, [])
    projectMap.get(key)!.push(issue)
  }
  return Array.from(projectMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, items]) => ({
      key,
      label: items[0].project_name ?? key,
      icon: <span className="inline-flex h-[13px] w-[13px] items-center justify-center rounded-sm bg-[var(--accent)] text-[8px] font-bold text-white">{key.charAt(0)}</span>,
      items,
    }))
}

function SheetCellDropdown<T>({
  value,
  display,
  options,
  onSelect,
  className,
}: {
  value: T
  display: React.ReactNode
  options: { label: string; value: T; icon?: React.ReactNode }[]
  onSelect: (val: T) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="relative h-full w-full">
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-full w-full items-center justify-between gap-1.5 px-2.5 text-xs text-[var(--text-primary)] hover:opacity-95 focus:outline-none transition-colors",
          className
        )}
      >
        <span className="flex items-center gap-1.5 truncate">{display}</span>
        <ChevronDown size={12} className="opacity-60 shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 mt-1 z-50 min-w-[140px] rounded-lg border border-slate-200 dark:border-zinc-800 bg-[var(--background)] py-1 shadow-lg">
            {options.map((opt) => (
              <button
                key={String(opt.value)}
                onClick={() => {
                  onSelect(opt.value)
                  setOpen(false)
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-hover)]"
              >
                <span className="flex w-3 shrink-0 items-center justify-center">
                  {opt.value === value && <Check size={11} className="text-[var(--accent)]" />}
                </span>
                {opt.icon}
                <span className="truncate">{opt.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function SheetRow({ issue, showProject }: { issue: Issue; showProject: boolean }) {
  const projectKey = issue.project_key ?? issue.identifier.split('-')[0]
  const update = useUpdateIssue(projectKey, issue.identifier)
  const quickStatus = useQuickStatus(projectKey, issue.identifier)
  const { data: members = [] } = useMembers()
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const [titleEditing, setTitleEditing] = useState(false)
  const [titleValue, setTitleValue] = useState(issue.title)

  const statusOpts = Object.values(IssueStatus).map((s) => ({
    label: s.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    value: s,
    icon: STATUS_ICONS[s],
  }))

  const priorityOpts = ['none', 'low', 'medium', 'high', 'urgent'].map((p) => ({
    label: p.charAt(0).toUpperCase() + p.slice(1),
    value: p as IssuePriority,
    icon: PRIORITY_ICONS[p],
  }))

  const memberOpts = [
    { label: 'Unassigned', value: 'unassigned', icon: <User size={12} className="text-[var(--text-muted)]" /> },
    ...members.map((m) => ({
      label: m.user.full_name || m.user.email,
      value: m.user.id,
      icon: <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="sm" />,
    })),
  ]

  const estimateOpts = [1, 2, 3, 5, 8, 13, 21].map((pt) => ({
    label: `${pt} points`,
    value: pt,
  }))

  function saveTitle() {
    setTitleEditing(false)
    const trimmed = titleValue.trim()
    if (trimmed && trimmed !== issue.title) {
      update.mutate({ title: trimmed })
    }
  }

  const assigneeDisplay = issue.assignee ? (
    <span className="flex items-center gap-1.5">
      <Avatar src={issue.assignee.avatar_url} name={issue.assignee.full_name || issue.assignee.email} size="sm" />
      <span className="truncate font-medium">{issue.assignee.full_name || issue.assignee.email}</span>
    </span>
  ) : (
    <span className="text-[var(--text-muted)]">Unassigned</span>
  )

  const estimateDisplay = issue.estimate ? `${issue.estimate} points` : <span className="text-[var(--text-muted)]">—</span>

  const statusColors: Record<string, string> = {
    backlog: "bg-slate-100/60 dark:bg-slate-800/30 text-slate-700 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 font-medium",
    todo: "bg-orange-50 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400 hover:bg-orange-100/50 dark:hover:bg-orange-950/30 font-medium",
    in_progress: "bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100/50 dark:hover:bg-blue-950/30 font-medium",
    done: "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100/50 dark:hover:bg-emerald-950/30 font-medium",
    cancelled: "bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:bg-red-100/50 dark:hover:bg-red-950/30 font-medium",
  }

  const priorityColors: Record<string, string> = {
    urgent: "bg-rose-50/70 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 hover:bg-rose-100/50 dark:hover:bg-rose-950/30 font-medium",
    high: "bg-orange-50/70 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400 hover:bg-orange-100/50 dark:hover:bg-orange-950/30 font-medium",
    medium: "bg-yellow-50/60 dark:bg-yellow-950/20 text-yellow-600 dark:text-yellow-400 hover:bg-yellow-100/50 dark:hover:bg-yellow-950/30 font-medium",
    low: "bg-sky-50/60 dark:bg-sky-950/20 text-sky-600 dark:text-sky-400 hover:bg-sky-100/50 dark:hover:bg-sky-950/30 font-medium",
    none: "bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)]",
  }

  return (
    <tr className="hover:bg-slate-50/50 dark:hover:bg-zinc-900/30 transition-colors group">
      {/* ID */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 px-3 py-1 font-mono text-[11px] text-[var(--text-muted)] font-semibold select-none bg-slate-50/50 dark:bg-zinc-950/10 text-center">
        <button
          onClick={() => setActiveIssueId(issue.identifier)}
          className="hover:text-[var(--accent)] hover:underline focus:outline-none"
        >
          {issue.identifier}
        </button>
      </td>

      {/* Title */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 p-0 text-xs">
        {titleEditing ? (
          <input
            autoFocus
            value={titleValue}
            onChange={(e) => setTitleValue(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveTitle()
              if (e.key === 'Escape') {
                setTitleValue(issue.title)
                setTitleEditing(false)
              }
            }}
            className="h-8 w-full px-2.5 bg-transparent border-0 outline-none ring-1 ring-[var(--accent)]/50 text-[var(--text-primary)]"
          />
        ) : (
          <div
            onDoubleClick={() => setTitleEditing(true)}
            className="flex h-8 items-center px-2.5 font-medium text-[var(--text-primary)] cursor-text select-text truncate"
            title="Double click to edit title"
          >
            {showProject && issue.project_key && (
              <span className="mr-1.5 rounded bg-[var(--surface-hover)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--text-muted)] select-none">
                {issue.project_key}
              </span>
            )}
            <span className="truncate">{issue.title}</span>
          </div>
        )}
      </td>

      {/* Status */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 p-0">
        <SheetCellDropdown
          value={issue.status}
          display={
            <>
              {STATUS_ICONS[issue.status] ?? STATUS_ICONS.backlog}
              <span className="capitalize">{issue.status.replace('_', ' ')}</span>
            </>
          }
          options={statusOpts}
          onSelect={(s) => quickStatus.mutate(s)}
          className={statusColors[issue.status]}
        />
      </td>

      {/* Priority */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 p-0">
        <SheetCellDropdown
          value={issue.priority}
          display={
            <>
              {PRIORITY_ICONS[issue.priority] ?? PRIORITY_ICONS.none}
              <span className="capitalize">{issue.priority}</span>
            </>
          }
          options={priorityOpts}
          onSelect={(priority) => update.mutate({ priority })}
          className={priorityColors[issue.priority]}
        />
      </td>

      {/* Assignee */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 p-0">
        <SheetCellDropdown
          value={issue.assignee?.id ?? 'unassigned'}
          display={assigneeDisplay}
          options={memberOpts}
          onSelect={(assigneeId) => {
            update.mutate({ assignee_id: assigneeId === 'unassigned' ? null : assigneeId })
          }}
          className="hover:bg-[var(--surface-hover)]"
        />
      </td>

      {/* Estimate */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 p-0">
        <SheetCellDropdown
          value={issue.estimate ?? 0}
          display={estimateDisplay}
          options={estimateOpts}
          onSelect={(estimate) => update.mutate({ estimate })}
          className="hover:bg-[var(--surface-hover)]"
        />
      </td>

      {/* Due Date */}
      <td className="border-r border-b border-slate-200 dark:border-zinc-800 p-0 align-middle">
        <div className="h-8 flex items-center justify-start px-1 hover:bg-[var(--surface-hover)]">
          <DatePicker
            value={issue.due_date ? issue.due_date.split('T')[0] : ''}
            onChange={(due) => update.mutate({ due_date: due || null })}
            placeholder="Set due date"
            borderless
            popoverAlign="left"
            className="text-[11px] w-full bg-transparent hover:bg-transparent"
          />
        </div>
      </td>
    </tr>
  )
}

export function IssueSheetView({ issues, showProject = false, groupBy }: Props) {
  const [sortBy, setSortBy] = useState<'id' | 'title' | 'status' | 'priority' | 'estimate'>('id')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())

  const sortedIssues = [...issues].sort((a, b) => {
    let comp = 0
    if (sortBy === 'id') {
      comp = a.identifier.localeCompare(b.identifier)
    } else if (sortBy === 'title') {
      comp = a.title.localeCompare(b.title)
    } else if (sortBy === 'status') {
      comp = a.status.localeCompare(b.status)
    } else if (sortBy === 'priority') {
      comp = a.priority.localeCompare(b.priority)
    } else if (sortBy === 'estimate') {
      comp = (a.estimate ?? 0) - (b.estimate ?? 0)
    }
    return sortOrder === 'asc' ? comp : -comp
  })

  function toggleSort(col: typeof sortBy) {
    if (sortBy === col) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(col)
      setSortOrder('asc')
    }
  }

  function toggleGroup(key: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  function renderHeader(col: typeof sortBy, label: string) {
    const active = sortBy === col
    return (
      <button
        onClick={() => toggleSort(col)}
        className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] focus:outline-none hover:text-[var(--text-primary)]"
      >
        <span>{label}</span>
        {active && (
          <span className="text-[10px] text-[var(--accent)] font-extrabold">
            {sortOrder === 'asc' ? '↑' : '↓'}
          </span>
        )}
      </button>
    )
  }

  const groups = groupBy ? groupIssues(sortedIssues, groupBy) : null

  return (
    <div className="w-full overflow-auto bg-[var(--background)]">
      <table className="w-full border-collapse border-t border-l border-slate-200 dark:border-zinc-800 text-left table-fixed">
        <colgroup>
          <col className="w-[85px]" />
          <col className="w-[380px]" />
          <col className="w-[140px]" />
          <col className="w-[120px]" />
          <col className="w-[160px]" />
          <col className="w-[100px]" />
          <col className="w-[140px]" />
        </colgroup>
        <thead>
          <tr className="bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 h-9 select-none sticky top-0 z-10 shadow-sm">
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3">{renderHeader('id', 'ID')}</th>
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3">{renderHeader('title', 'Title')}</th>
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3">{renderHeader('status', 'Status')}</th>
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3">{renderHeader('priority', 'Priority')}</th>
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3 font-semibold text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Assignee</th>
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3">{renderHeader('estimate', 'Est.')}</th>
            <th className="border-r border-slate-200 dark:border-zinc-800 px-3 font-semibold text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Due Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
          {groups ? (
            groups.map((group) => {
              const isCollapsed = collapsedGroups.has(group.key)
              return (
                <optgroup key={group.key} label={group.label} className="contents">
                  <tr
                    onClick={() => toggleGroup(group.key)}
                    className="bg-slate-50/80 dark:bg-zinc-900/50 border-b border-slate-200 dark:border-zinc-800 cursor-pointer select-none hover:bg-slate-100 dark:hover:bg-zinc-900"
                  >
                    <td colSpan={7} className="px-3 py-1.5 align-middle border-r border-slate-200 dark:border-zinc-800">
                      <div className="flex items-center gap-2 font-bold text-[11px] text-slate-700 dark:text-zinc-300 uppercase tracking-wide">
                        {isCollapsed ? <ChevronRight size={12} className="text-slate-400" /> : <ChevronDown size={12} className="text-slate-400" />}
                        <span className="flex items-center gap-1.5">
                          {group.icon}
                          {group.label}
                        </span>
                        <span className="rounded-full bg-slate-200/70 dark:bg-zinc-800 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-500 dark:text-zinc-400">
                          {group.items.length}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {!isCollapsed && group.items.map((issue) => (
                    <SheetRow key={issue.id} issue={issue} showProject={showProject} />
                  ))}
                </optgroup>
              )
            })
          ) : (
            sortedIssues.map((issue) => (
              <SheetRow key={issue.id} issue={issue} showProject={showProject} />
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
