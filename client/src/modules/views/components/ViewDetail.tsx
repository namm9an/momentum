import { useParams, useNavigate } from 'react-router-dom'
import * as Popover from '@radix-ui/react-popover'
import {
  ArrowLeft,
  Layers,
  Share2,
  Pencil,
  Trash2,
  Loader2,
  ChevronDown,
  Star,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useView, useViewIssues, useDeleteView, useUpdateView, useStarView, useUnstarView } from '../hooks/useViews'
import { IssueRow } from '@/modules/issue/components/IssueRow'
import { CreateViewModal } from './CreateViewModal'
import { MultiSelect, CompoundFilter, STATUS_OPTIONS, PRIORITY_OPTIONS } from './ViewFilterControls'
import { useState, useMemo, useEffect } from 'react'
import type { ViewFilters, CreateViewData, FilterSpec } from '../services/viewsApi'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useLabels } from '@/modules/issue/hooks/useIssues'
import { cn } from '@/shared/lib/utils'

import { isToday, isPast, parseISO, isThisWeek } from 'date-fns'
import {
  STATUS_COLUMNS, STATUS_LABEL, STATUS_COLOR, STATUS_ICON,
  PRIORITY_ORDER, PRIORITY_LABEL,
} from '@/shared/components/board/boardConfig'
import type { Issue } from '@/shared/types/models'

const STATUS_LABELS: Record<string, string> = {
  backlog: 'Backlog',
  todo: 'Todo',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  cancelled: 'Stopped',
}

const PRIORITY_LABELS: Record<string, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  none: 'No Priority',
}


type SwimlaneKey = 'none' | 'assignee' | 'priority' | 'estimate' | 'due_date' | 'epic' | 'label' | 'sprint'

const SWIMLANE_OPTIONS: { value: SwimlaneKey; label: string }[] = [
  { value: 'none',      label: 'None' },
  { value: 'assignee',  label: 'Assignee' },
  { value: 'priority',  label: 'Priority' },
  { value: 'estimate',  label: 'Estimation Points' },
  { value: 'due_date',  label: 'Due Date' },
  { value: 'epic',      label: 'Epic' },
  { value: 'label',     label: 'Label' },
  { value: 'sprint',    label: 'Sprint' },
]

interface SwimlaneRow {
  key: string
  label: string
  issues: Issue[]
}

function getSwimlaneRows(issues: Issue[], swimlane: SwimlaneKey, members: any[]): SwimlaneRow[] {
  if (swimlane === 'none') return []

  if (swimlane === 'priority') {
    return PRIORITY_ORDER.map(p => ({
      key: p,
      label: PRIORITY_LABEL[p],
      issues: issues.filter(i => (i.priority ?? 'none') === p),
    })).filter(r => r.issues.length > 0)
  }

  if (swimlane === 'assignee') {
    const map = new Map<string, { label: string; avatarUrl?: string; issues: Issue[] }>()
    
    // Seed all workspace members
    members.forEach(m => {
      map.set(m.user.id, {
        label: m.user.full_name || m.user.email,
        avatarUrl: m.user.avatar_url,
        issues: []
      })
    })

    // Group issues by assignee
    for (const issue of issues) {
      const key = issue.assignee?.id ?? '__unassigned__'
      const label = issue.assignee?.full_name ?? 'Unassigned'
      if (!map.has(key)) {
        map.set(key, {
          label,
          avatarUrl: issue.assignee?.avatar_url,
          issues: []
        })
      }
      map.get(key)!.issues.push(issue)
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a === '__unassigned__' ? 1 : b === '__unassigned__' ? -1 : 0)
      .map(([key, v]) => ({ key, label: v.label, issues: v.issues, avatarUrl: v.avatarUrl }))
  }

  if (swimlane === 'estimate') {
    const map = new Map<number, Issue[]>()
    const unestimated: Issue[] = []
    for (const issue of issues) {
      if (issue.estimate == null) { unestimated.push(issue); continue }
      if (!map.has(issue.estimate)) map.set(issue.estimate, [])
      map.get(issue.estimate)!.push(issue)
    }
    const rows: SwimlaneRow[] = Array.from(map.entries())
      .sort(([a], [b]) => a - b)
      .map(([p, rowIssues]) => ({
        key: String(p),
        label: `${p} ${p === 1 ? 'pt' : 'pts'}`,
        issues: rowIssues,
      }))
    if (unestimated.length > 0) rows.push({ key: '__none__', label: 'Not Estimated', issues: unestimated })
    return rows
  }

  if (swimlane === 'due_date') {
    const buckets: SwimlaneRow[] = [
      { key: 'overdue',   label: 'Overdue',    issues: [] },
      { key: 'today',     label: 'Due Today',  issues: [] },
      { key: 'this_week', label: 'This Week',  issues: [] },
      { key: 'later',     label: 'Later',      issues: [] },
      { key: 'none',      label: 'No Due Date',issues: [] },
    ]
    for (const issue of issues) {
      if (!issue.due_date) { buckets[4].issues.push(issue); continue }
      const d = parseISO(issue.due_date)
      if (isToday(d)) buckets[1].issues.push(issue)
      else if (isPast(d)) buckets[0].issues.push(issue)
      else if (isThisWeek(d)) buckets[2].issues.push(issue)
      else buckets[3].issues.push(issue)
    }
    return buckets.filter(b => b.issues.length > 0)
  }

  if (swimlane === 'epic') {
    const map = new Map<string, { label: string; issues: Issue[] }>()
    for (const issue of issues) {
      const key = issue.epic_id ?? '__none__'
      const label = issue.epic_name ?? 'No Epic'
      if (!map.has(key)) map.set(key, { label, issues: [] })
      map.get(key)!.issues.push(issue)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a === '__none__' ? 1 : b === '__none__' ? -1 : 0)
      .map(([key, v]) => ({ key, label: v.label, issues: v.issues }))
  }

  if (swimlane === 'label') {
    const map = new Map<string, { label: string; issues: Issue[] }>()
    for (const issue of issues) {
      if (!issue.labels || issue.labels.length === 0) {
        if (!map.has('__none__')) map.set('__none__', { label: 'No Label', issues: [] })
        map.get('__none__')!.issues.push(issue)
      } else {
        const lbl = issue.labels[0]
        if (!map.has(lbl.id)) map.set(lbl.id, { label: lbl.name, issues: [] })
        map.get(lbl.id)!.issues.push(issue)
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a === '__none__' ? 1 : b === '__none__' ? -1 : 0)
      .map(([key, v]) => ({ key, label: v.label, issues: v.issues }))
  }

  if (swimlane === 'sprint') {
    const map = new Map<string, { label: string; issues: Issue[] }>()
    for (const issue of issues) {
      const key = issue.cycle_id ?? '__none__'
      const label = issue.cycle_id ? (issue.cycle_name ?? 'Sprint') : 'No Sprint'
      if (!map.has(key)) map.set(key, { label, issues: [] })
      map.get(key)!.issues.push(issue)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a === '__none__' ? 1 : b === '__none__' ? -1 : 0)
      .map(([key, v]) => ({ key, label: v.label, issues: v.issues }))
  }

  return []
}



function specValues(spec: FilterSpec | undefined): string[] {
  if (!spec) return []
  if (Array.isArray(spec)) return spec
  if ('values' in spec) return spec.values ?? []
  return []
}

function specOp(spec: FilterSpec | undefined): string | null {
  if (!spec || Array.isArray(spec)) return null
  return (spec as { op: string }).op
}

function ActiveFilters({
  filters,
  onRemove,
}: {
  filters: ViewFilters
  onRemove?: (key: string) => void
}) {
  const pills: { key: string; label: string; color: string }[] = []

  const statusVals = specValues(filters.status)
  if (statusVals.length) {
    pills.push({
      key: 'status',
      label: `Status: ${statusVals.map((s) => STATUS_LABELS[s] ?? s).join(', ')}`,
      color: 'bg-blue-500/10 text-blue-400',
    })
  }
  const priorityVals = specValues(filters.priority)
  if (priorityVals.length) {
    pills.push({
      key: 'priority',
      label: `Priority: ${priorityVals.map((p) => PRIORITY_LABELS[p] ?? p).join(', ')}`,
      color: 'bg-orange-500/10 text-orange-400',
    })
  }
  const assigneeOp = specOp(filters.assignee)
  const assigneeVals = specValues(filters.assignee)
  if (assigneeOp === 'is_empty') {
    pills.push({ key: 'assignee', label: 'Assignee: empty', color: 'bg-emerald-500/10 text-emerald-400' })
  } else if (assigneeOp === 'is_not_empty') {
    pills.push({ key: 'assignee', label: 'Assignee: set', color: 'bg-emerald-500/10 text-emerald-400' })
  } else if (assigneeVals.length) {
    pills.push({
      key: 'assignee',
      label: `${assigneeVals.length} assignee${assigneeVals.length > 1 ? 's' : ''}`,
      color: 'bg-emerald-500/10 text-emerald-400',
    })
  }
  const labelOp = specOp(filters.label)
  const labelVals = specValues(filters.label)
  if (labelOp === 'is_empty') {
    pills.push({ key: 'label', label: 'Label: empty', color: 'bg-purple-500/10 text-purple-400' })
  } else if (labelOp === 'is_not_empty') {
    pills.push({ key: 'label', label: 'Label: set', color: 'bg-purple-500/10 text-purple-400' })
  } else if (labelVals.length) {
    pills.push({
      key: 'label',
      label: `${labelVals.length} label${labelVals.length > 1 ? 's' : ''}`,
      color: 'bg-purple-500/10 text-purple-400',
    })
  }
  if (filters.has_cycle === true) {
    pills.push({ key: 'has_cycle', label: 'In sprint', color: 'bg-cyan-500/10 text-cyan-400' })
  }
  if (filters.is_triage === true) {
    pills.push({ key: 'is_triage', label: 'Triage', color: 'bg-red-500/10 text-red-400' })
  }

  if (pills.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pills.map((p) => (
        <span
          key={p.key}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${p.color}`}
        >
          {p.label}
          {onRemove && (
            <button
              onClick={() => onRemove(p.key)}
              className="ml-0.5 rounded-full hover:opacity-70 transition-opacity"
              aria-label={`Remove ${p.label} filter`}
            >
              <X size={10} />
            </button>
          )}
        </span>
      ))}
    </div>
  )
}

// ── Status-grouped list section (Linear-style) ───────────────────────────────
function StatusGroup({
  status,
  issues,
  allIds,
}: {
  status: string
  issues: Issue[]
  allIds: string[]
}) {
  const [collapsed, setCollapsed] = useState(false)
  if (issues.length === 0) return null
  return (
    <div className="border-b border-[var(--border)]/40">
      <button
        onClick={() => setCollapsed((v) => !v)}
        className="flex h-9 w-full items-center gap-2 bg-[var(--surface)] px-4 transition-colors hover:bg-[var(--surface-hover)] select-none"
      >
        <ChevronDown
          size={12}
          className={`shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${collapsed ? '-rotate-90' : ''}`}
        />
        <span style={{ color: STATUS_COLOR[status] }}>{STATUS_ICON[status]}</span>
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {STATUS_LABEL[status]}
        </span>
        <span className="ml-1 rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
          {issues.length}
        </span>
      </button>
      {!collapsed && (
        <div className="divide-y divide-[var(--border)]/20">
          {issues.map((issue, i) => (
            <IssueRow key={issue.id} issue={issue} showProject allIds={allIds} index={i} />
          ))}
        </div>
      )}
    </div>
  )
}

export function ViewDetail() {
  const { viewId } = useParams<{ viewId: string }>()
  const navigate = useNavigate()
  const { data: view, isLoading: viewLoading } = useView(viewId ?? '')
  const { data: members = [] } = useMembers()
  const { data: labels = [] } = useLabels()
  const deleteView = useDeleteView()
  const updateView = useUpdateView()

  const starView = useStarView()
  const unstarView = useUnstarView()

  const [showEdit, setShowEdit] = useState(false)
  const [isFavorite, setIsFavorite] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const [swimlane, setSwimlane] = useState<SwimlaneKey>('none')
  const [activeSortBy, setActiveSortBy] = useState('-updated_at')
  const [showDisplay, setShowDisplay] = useState(false)
  const [showFilter, setShowFilter] = useState(false)
  const [openSection, setOpenSection] = useState<'group' | 'sort' | null>(null)

  const memberOptions = members.map((m: { user: { id: string; full_name: string; email: string } }) => ({
    value: m.user.id,
    label: m.user.full_name || m.user.email,
  }))
  const labelOptions = labels.map((l: { id: string; name: string; color?: string }) => ({
    value: l.id,
    label: l.name,
    color: l.color,
  }))

  // Sync star state from server
  useEffect(() => {
    if (view) setIsFavorite(view.is_starred)
  }, [view?.is_starred])

  // Ephemeral filters layered on top of saved view filters
  const [ephemeralFilters, setEphemeralFilters] = useState<Partial<ViewFilters>>({})
  const hasEphemeral = Object.keys(ephemeralFilters).length > 0

  // Single hook — passes extraFilters when ephemeral state is active
  const { data: issues = [], isLoading: issuesLoading } = useViewIssues(
    viewId ?? '',
    hasEphemeral ? ephemeralFilters : undefined,
  )

  // Sync display preferences from persisted view on navigation.
  useEffect(() => {
    setSwimlane('none')
    setActiveSortBy(view?.sort_by ?? '-updated_at')
  }, [view?.id])

  const isLoading = viewLoading || issuesLoading

  function handleDelete() {
    if (!viewId) return
    deleteView.mutate(viewId, {
      onSuccess: () => {
        toast.success('View deleted')
        navigate('/app/views')
      },
      onError: () => toast.error('Failed to delete view'),
    })
  }

  async function handleUpdate(data: CreateViewData) {
    if (!viewId) return
    try {
      await updateView.mutateAsync({ id: viewId, data })
      toast.success('View updated')
      setShowEdit(false)
    } catch {
      toast.error('Failed to update view')
      throw new Error('update failed')
    }
  }

  function handleSaveEphemeral() {
    if (!viewId || !view) return
    const merged = { ...view.filters, ...ephemeralFilters }
    updateView.mutate(
      { id: viewId, data: { filters: merged as ViewFilters } },
      {
        onSuccess: () => {
          setEphemeralFilters({})
          toast.success('View filters saved')
        },
        onError: () => toast.error('Failed to save view'),
      }
    )
  }

  const toggleGroup = (status: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [status]: !prev[status] }))
  }

  const swimlaneRows = useMemo(() => {
    return getSwimlaneRows(issues, swimlane, members)
  }, [issues, swimlane, members])

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Loader2 size={16} className="animate-spin" />
          Loading view...
        </div>
      </div>
    )
  }

  if (!view) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3">
        <p className="text-sm text-[var(--text-muted)]">View not found</p>
        <button
          onClick={() => navigate('/app/views')}
          className="text-xs text-[var(--accent)] hover:underline"
        >
          Back to views
        </button>
      </div>
    )
  }

  const allIds = issues.map((i) => i.identifier)

  const STATUS_COLORS: Record<string, string> = {
    backlog: 'bg-slate-400',
    todo: 'bg-amber-500',
    in_progress: 'bg-blue-500',
    in_review: 'bg-purple-500',
    done: 'bg-green-500',
    cancelled: 'bg-red-500',
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-[var(--border)] bg-[var(--surface)]/50 backdrop-blur-sm shrink-0">
        <div className="w-full px-8 py-4">
          <div className="flex items-center gap-3 mb-2.5">
            <button
              onClick={() => navigate('/app/views')}
              className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ArrowLeft size={16} />
            </button>
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Layers size={12} />
              <span>Views</span>
              <span>/</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                {view.name}
              </h1>
              <button
                onClick={() => {
                  const prev = isFavorite
                  setIsFavorite(!prev)
                  if (prev) {
                    unstarView.mutate(view.id, {
                      onError: () => {
                        setIsFavorite(prev)
                        toast.error('Failed to remove from favourites')
                      },
                    })
                  } else {
                    starView.mutate(view.id, {
                      onError: () => {
                        setIsFavorite(prev)
                        toast.error('Failed to add to favourites')
                      },
                    })
                  }
                }}
                className={`rounded p-1 transition-colors ${
                  isFavorite
                    ? 'text-yellow-400 hover:text-yellow-300'
                    : 'text-[var(--text-muted)] hover:text-yellow-400'
                }`}
                aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Star size={14} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
              {view.is_shared && (
                <span className="flex items-center gap-1 rounded-full bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-400 font-medium">
                  <Share2 size={8} /> Shared
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowEdit(true)}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
              >
                <Pencil size={12} /> Edit
              </button>
              <button
                onClick={handleDelete}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400 transition-colors"
              >
                <Trash2 size={12} /> Delete
              </button>
            </div>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)] font-medium">
            {issues.length} issue{issues.length !== 1 ? 's' : ''}
            {view.created_by_name && (
              <span className="ml-2 text-[var(--text-muted)] font-normal">· by {view.created_by_name}</span>
            )}
          </p>

          {/* Toolbar row */}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-[var(--border)]/30">
            <div className="flex items-center gap-3 flex-wrap">
              <ActiveFilters
                filters={{ ...view.filters, ...ephemeralFilters }}
                onRemove={(key) =>
                  setEphemeralFilters((prev) => ({
                    ...prev,
                    [key]: key === 'has_cycle' || key === 'is_triage' ? undefined : [],
                  }))
                }
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Filter popover */}
              <Popover.Root open={showFilter} onOpenChange={setShowFilter}>
                <Popover.Trigger asChild>
                  <button
                    className={cn(
                      'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors border',
                      showFilter
                        ? 'border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <SlidersHorizontal size={12} />
                    Filter
                    {Object.keys({ ...view.filters, ...ephemeralFilters }).filter((k) => {
                      const v = ({ ...view.filters, ...ephemeralFilters } as Record<string, unknown>)[k]
                      return v !== undefined && (!Array.isArray(v) || (v as unknown[]).length > 0)
                    }).length > 0 && (
                      <span className="ml-1 rounded-full bg-[var(--accent)] px-1.5 text-[9px] text-white font-bold">
                        {Object.keys({ ...view.filters, ...ephemeralFilters }).filter((k) => {
                          const v = ({ ...view.filters, ...ephemeralFilters } as Record<string, unknown>)[k]
                          return v !== undefined && (!Array.isArray(v) || (v as unknown[]).length > 0)
                        }).length}
                      </span>
                    )}
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={6}
                    collisionPadding={8}
                    className="z-[9999] w-72 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl p-3 outline-none"
                  >
                    <p className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase mb-2">Filters</p>
                    <div className="flex flex-wrap gap-2">
                      <MultiSelect
                        label="Status"
                        options={STATUS_OPTIONS}
                        selected={Array.isArray(({ ...view.filters, ...ephemeralFilters }).status)
                          ? (({ ...view.filters, ...ephemeralFilters }).status as string[])
                          : []}
                        onChange={(vals) => setEphemeralFilters((prev) => ({ ...prev, status: vals }))}
                      />
                      <MultiSelect
                        label="Priority"
                        options={PRIORITY_OPTIONS}
                        selected={Array.isArray(({ ...view.filters, ...ephemeralFilters }).priority)
                          ? (({ ...view.filters, ...ephemeralFilters }).priority as string[])
                          : []}
                        onChange={(vals) => setEphemeralFilters((prev) => ({ ...prev, priority: vals }))}
                      />
                      <CompoundFilter
                        label="Assignee"
                        options={memberOptions}
                        value={({ ...view.filters, ...ephemeralFilters }).assignee}
                        onChange={(v) => setEphemeralFilters((prev) => ({ ...prev, assignee: v }))}
                      />
                      <CompoundFilter
                        label="Label"
                        options={labelOptions}
                        value={({ ...view.filters, ...ephemeralFilters }).label}
                        onChange={(v) => setEphemeralFilters((prev) => ({ ...prev, label: v }))}
                      />
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              {/* Display popover — Portal-rendered to escape backdrop-blur stacking context */}
              <Popover.Root
                open={showDisplay}
                onOpenChange={(o) => { setShowDisplay(o); if (!o) setOpenSection(null) }}
              >
                <Popover.Trigger asChild>
                  <button
                    className={cn(
                      'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors border',
                      showDisplay
                        ? 'border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <SlidersHorizontal size={12} />
                    Display
                    {(swimlane !== 'none' || activeSortBy !== '-updated_at') && (
                      <span className="ml-1 rounded-full bg-[var(--accent)] px-1.5 text-[9px] text-white font-bold">
                        {(swimlane !== 'none' ? 1 : 0) + (activeSortBy !== '-updated_at' ? 1 : 0)}
                      </span>
                    )}
                  </button>
                </Popover.Trigger>

                <Popover.Portal>
                  <Popover.Content
                    align="end"
                    sideOffset={6}
                    collisionPadding={8}
                    className="z-[9999] w-56 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden outline-none"
                  >
                    {/* Group by row */}
                    <div className="px-3 pt-3 pb-1">
                      <p className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase mb-1.5">Group by</p>
                      <button
                        type="button"
                        onClick={() => setOpenSection(openSection === 'group' ? null : 'group')}
                        className="flex w-full items-center justify-between rounded-md bg-[var(--surface-hover)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--border)] transition-colors"
                      >
                        <span>{SWIMLANE_OPTIONS.find(o => o.value === swimlane)?.label ?? 'None'}</span>
                        <ChevronDown size={11} className={`text-[var(--text-muted)] transition-transform ${openSection === 'group' ? 'rotate-180' : ''}`} />
                      </button>
                      {openSection === 'group' && (
                        <div className="mt-1 rounded-md border border-[var(--border)] bg-[var(--background)] overflow-hidden">
                          {SWIMLANE_OPTIONS.map((o) => (
                            <button
                              key={o.value}
                              type="button"
                              onClick={() => { setSwimlane(o.value); setOpenSection(null) }}
                              className={cn(
                                'flex w-full items-center justify-between px-2.5 py-1.5 text-xs transition-colors',
                                swimlane === o.value
                                  ? 'text-[var(--accent)] bg-[var(--accent)]/8'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]',
                              )}
                            >
                              {o.label}
                              {swimlane === o.value && <span className="text-[var(--accent)] text-[10px]">✓</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Sort by row */}
                    <div className="px-3 pt-2 pb-3">
                      <p className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase mb-1.5">Sort by</p>
                      <button
                        type="button"
                        onClick={() => setOpenSection(openSection === 'sort' ? null : 'sort')}
                        className="flex w-full items-center justify-between rounded-md bg-[var(--surface-hover)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--border)] transition-colors"
                      >
                        <span>{{ '-updated_at': 'Last updated', '-created_at': 'Created', 'priority': 'Priority', 'due_date': 'Due date' }[activeSortBy] ?? 'Last updated'}</span>
                        <ChevronDown size={11} className={`text-[var(--text-muted)] transition-transform ${openSection === 'sort' ? 'rotate-180' : ''}`} />
                      </button>
                      {openSection === 'sort' && (
                        <div className="mt-1 rounded-md border border-[var(--border)] bg-[var(--background)] overflow-hidden">
                          {([
                            { value: '-updated_at', label: 'Last updated' },
                            { value: '-created_at', label: 'Created' },
                            { value: 'priority', label: 'Priority' },
                            { value: 'due_date', label: 'Due date' },
                          ] as const).map((o) => (
                            <button
                              key={o.value}
                              type="button"
                              onClick={() => { setActiveSortBy(o.value); setOpenSection(null) }}
                              className={cn(
                                'flex w-full items-center justify-between px-2.5 py-1.5 text-xs transition-colors',
                                activeSortBy === o.value
                                  ? 'text-[var(--accent)] bg-[var(--accent)]/8'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]',
                              )}
                            >
                              {o.label}
                              {activeSortBy === o.value && <span className="text-[var(--accent)] text-[10px]">✓</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Save as default */}
                    <div className="border-t border-[var(--border)]">
                      <button
                        type="button"
                        onClick={() => {
                          if (!viewId) return
                          updateView.mutate(
                            { id: viewId, data: { group_by: swimlane, sort_by: activeSortBy } },
                            {
                              onSuccess: () => {
                                setShowDisplay(false)
                                setOpenSection(null)
                                toast.success('Display preference saved')
                              },
                            }
                          )
                        }}
                        className="w-full px-3 py-2.5 text-left text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                      >
                        Save as default
                      </button>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

            </div>
          </div>

          {/* Ephemeral filter bar */}
          {hasEphemeral && (
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-[var(--border)]/30">
              <span className="text-[10px] font-semibold text-[var(--accent)] px-1.5 py-0.5 rounded bg-[var(--accent)]/10">
                Edited
              </span>
              <button
                onClick={handleSaveEphemeral}
                disabled={updateView.isPending}
                className="text-[10px] font-medium text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors disabled:opacity-50"
              >
                Save changes
              </button>
              <button
                onClick={() => setEphemeralFilters({})}
                className="flex items-center gap-0.5 text-[10px] text-[var(--text-muted)] hover:text-red-400 transition-colors"
              >
                <X size={10} /> Clear
              </button>
            </div>
          )}

        </div>
      </div>

      {/* Content Container */}
      <div className="flex-1 overflow-hidden">
        {issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-[var(--surface-hover)] mb-3">
              <Layers size={24} className="text-[var(--text-muted)]/30" />
            </div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No tasks match this view
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Try adjusting the filters to see more results.
            </p>
          </div>
        ) : (
          <div className="h-full overflow-y-auto bg-[var(--background)]">
            {/* Sticky column header */}
            <div
              className="sticky top-0 z-10 grid h-8 shrink-0 items-center border-b border-[var(--border)] bg-[var(--surface)] px-6 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              style={{ gridTemplateColumns: '16px 16px 80px 1fr 160px 120px 50px 24px', gap: '12px' }}
            >
              <span />
              <span />
              <span>ID</span>
              <span>Title</span>
              <span>Labels</span>
              <span>Due Date</span>
              <span>Est.</span>
              <span className="text-center">@</span>
            </div>

            {swimlane === 'none' ? (
              <div>
                {STATUS_COLUMNS.map((status) => (
                  <StatusGroup
                    key={status}
                    status={status}
                    issues={issues.filter((i) => i.status === status)}
                    allIds={allIds}
                  />
                ))}
              </div>
            ) : (
              swimlaneRows.map(row => {
                const isCollapsed = collapsedGroups[row.key]
                const dotColor = STATUS_COLORS[row.key] ?? 'bg-[var(--text-muted)]/40'

                return (
                  <div key={row.key} className="border-b border-[var(--border)]/40">
                    <div
                      onClick={() => toggleGroup(row.key)}
                      className="flex items-center gap-2.5 px-6 py-2.5 hover:bg-[var(--surface-hover)] cursor-pointer select-none transition-colors"
                    >
                      <ChevronDown
                        size={12}
                        className={`text-[var(--text-muted)] shrink-0 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                      />
                      <span className={`size-2 rounded-full ${dotColor} shrink-0`} />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">{row.label}</span>
                      <span className="ml-1 text-[10px] text-[var(--text-muted)] tabular-nums">{row.issues.length}</span>
                    </div>
                    {!isCollapsed && (
                      <div className="divide-y divide-[var(--border)]/20">
                        {row.issues.map((issue, i) => (
                          <IssueRow key={issue.id} issue={issue} showProject allIds={allIds} index={i} />
                        ))}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>

      {/* Edit modal */}
      {showEdit && (
        <CreateViewModal
          open
          onClose={() => setShowEdit(false)}
          onSubmit={handleUpdate}
          isPending={updateView.isPending}
          initialData={{
            name: view.name,
            description: view.description,
            filters: view.filters,
            is_shared: view.is_shared,
            icon: view.icon,
            project_id: view.project_id ?? null,
          }}
        />
      )}
    </div>
  )
}
