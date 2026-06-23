import { useState } from 'react'
import axios from 'axios'
import { PersonalDashboard } from './PersonalDashboard'
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors, closestCorners, useDroppable,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CircleUser, RefreshCw, Plus } from 'lucide-react'
import { CreateIssueModal } from './CreateIssueModal'
import { isToday, isPast, parseISO, isThisWeek } from 'date-fns'
import { useMyIssues } from '../hooks/useMyIssues'
import { useUpdateMyIssueStatus } from '../hooks/useIssueMutations'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import type { Membership } from '@/shared/types/models'
import { IssueListSkeleton } from './IssueListSkeleton'
import { EmptyState } from '@/shared/components/data/EmptyState'
import { Avatar } from '@/shared/components/ui/Avatar'
import type { Issue } from '@/shared/types/models'
import { useUiStore } from '@/shared/stores/uiStore'
import { cn } from '@/shared/lib/utils'
import { IssueSheetView } from './IssueSheetView'
import {
  COL_GAP, COL_W, BOARD_PX, computeBoardWidth,
  STATUS_COLUMNS, STATUS_LABEL, STATUS_COLOR, STATUS_ICON,
  PRIORITY_ORDER, PRIORITY_LABEL,
} from '@/shared/components/board/boardConfig'
import { TaskCardContent } from '@/shared/components/board/TaskCardContent'
import { StatusHeaderRow } from '@/shared/components/board/StatusHeaderRow'
import { SwimlaneBandShell } from '@/shared/components/board/SwimlaneBandShell'
import { EmptyColumn } from '@/shared/components/board/EmptyColumn'
import type { BoardColumnDef } from '@/shared/components/board/types'

// Fixed status columns (cross-project My Tasks board groups by IssueStatus).
const STATUS_COLUMN_DEFS: BoardColumnDef[] = STATUS_COLUMNS.map(s => ({
  id: s,
  name: STATUS_LABEL[s],
  color: STATUS_COLOR[s],
  icon: STATUS_ICON[s],
}))

const BOARD_WIDTH = computeBoardWidth(STATUS_COLUMN_DEFS.length)

// ── Swimlane config ───────────────────────────────────────────────────────────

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

function getSwimlaneRows(issues: Issue[], swimlane: SwimlaneKey, members: Membership[] = [], currentUserId?: string): SwimlaneRow[] {
  if (swimlane === 'none') return []

  if (swimlane === 'priority') {
    return PRIORITY_ORDER.map(p => ({
      key: p,
      label: PRIORITY_LABEL[p],
      issues: issues.filter(i => (i.priority ?? 'none') === p),
    })).filter(r => r.issues.length > 0)
  }

  if (swimlane === 'assignee') {
    // Current user always first, rest sorted alphabetically, unassigned last.
    const sorted = [...members].sort((a, b) => {
      if (a.user.id === currentUserId) return -1
      if (b.user.id === currentUserId) return 1
      return (a.user.full_name || a.user.email).localeCompare(b.user.full_name || b.user.email)
    })
    const rows: SwimlaneRow[] = sorted.map(m => ({
      key: m.user.id,
      label: m.user.full_name || m.user.email,
      issues: issues.filter(i => i.assignee?.id === m.user.id),
    }))
    const unassigned = issues.filter(i => !i.assignee)
    if (unassigned.length > 0) {
      rows.push({ key: '__unassigned__', label: 'Unassigned', issues: unassigned })
    }
    return rows
  }

  if (swimlane === 'estimate') {
    // Group by the actual estimate value so EVERY issue lands in exactly one band.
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
    // Group by the FIRST label so each issue appears in exactly one band.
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

// ── Card wrapper (drag to change status, click to open) ─────────────────────────

function MyTaskCard({ issue }: { issue: Issue }) {
  const setActiveIssueId = useUiStore(s => s.setActiveIssueId)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id })
  return (
    <TaskCardContent
      ref={setNodeRef}
      issue={issue}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={cn('cursor-grab', isDragging && 'opacity-30')}
      onClick={() => setActiveIssueId(issue.identifier)}
    />
  )
}

// ── Droppable status cell ────────────────────────────────────────────────────────

function StatusCell({ status, bandKey, issues, inBand }: { status: string; bandKey: string; issues: Issue[]; inBand: boolean }) {
  const containerId = `${status}__${bandKey}`
  const { setNodeRef, isOver } = useDroppable({ id: containerId })
  return (
    <SortableContext id={containerId} items={issues.map(i => i.id)} strategy={verticalListSortingStrategy}>
      <div
        ref={setNodeRef}
        style={{ width: COL_W }}
        className={cn('flex shrink-0 flex-col gap-3 rounded-lg transition-colors', isOver && 'bg-[var(--accent)]/5 ring-1 ring-[var(--accent)]/30')}
      >
        {issues.length === 0
          ? <EmptyColumn inBand={inBand} />
          : issues.map(issue => <MyTaskCard key={issue.id} issue={issue} />)}
      </div>
    </SortableContext>
  )
}

// ── Column grid (shared status columns) ─────────────────────────────────────────

function ColumnGrid({ issues, bandKey, inBand = false }: { issues: Issue[]; bandKey: string; inBand?: boolean }) {
  return (
    <div className="flex" style={{ gap: COL_GAP, paddingLeft: BOARD_PX, paddingRight: BOARD_PX, paddingTop: 12, paddingBottom: 12 }}>
      {STATUS_COLUMN_DEFS.map(col => (
        <StatusCell key={col.id} status={col.id} bandKey={bandKey} inBand={inBand} issues={issues.filter(i => i.status === col.id)} />
      ))}
    </div>
  )
}

// ── Swimlane band ────────────────────────────────────────────────────────────────

function SwimlaneBand({ row, swimlane }: { row: SwimlaneRow; swimlane: SwimlaneKey }) {
  const [collapsed, setCollapsed] = useState(false)
  const totalPts = row.issues.reduce((s, i) => s + (i.estimate ?? 0), 0)
  const columnCounts: Record<string, number> = {}
  for (const col of STATUS_COLUMN_DEFS) {
    columnCounts[col.id] = row.issues.filter(i => i.status === col.id).length
  }

  return (
    <SwimlaneBandShell
      label={row.label}
      count={row.issues.length}
      totalPts={totalPts}
      columns={STATUS_COLUMN_DEFS}
      columnCounts={columnCounts}
      collapsed={collapsed}
      onToggle={() => setCollapsed(v => !v)}
      width={BOARD_WIDTH}
      avatar={
        swimlane === 'assignee' && row.key !== '__unassigned__'
          ? <Avatar name={row.label} size="sm" className="ring-1 ring-[var(--border)]" />
          : undefined
      }
    >
      <ColumnGrid issues={row.issues} bandKey={row.key} inBand />
    </SwimlaneBandShell>
  )
}

// ── Unified board ────────────────────────────────────────────────────────────────

function UnifiedBoard({ issues, swimlane, rows }: { issues: Issue[]; swimlane: SwimlaneKey; rows: SwimlaneRow[] }) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const updateStatus = useUpdateMyIssueStatus()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const activeIssue = activeId ? issues.find(i => i.id === activeId) ?? null : null

  const counts: Record<string, { count: number; pts: number }> = {}
  for (const col of STATUS_COLUMN_DEFS) {
    const colIssues = issues.filter(i => i.status === col.id)
    counts[col.id] = { count: colIssues.length, pts: colIssues.reduce((s, i) => s + (i.estimate ?? 0), 0) }
  }

  function handleDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveId(null)
    const { active, over } = e
    console.log('[DnD] end — active:', active.id, '| over:', over?.id ?? 'null')
    if (!over) { console.warn('[DnD] bailed: no over'); return }
    const dragged = issues.find(i => i.id === active.id)
    if (!dragged) { console.warn('[DnD] bailed: dragged not found', active.id); return }
    const overId = String(over.id)
    const targetStatus = overId.includes('__')
      ? overId.split('__')[0]
      : issues.find(i => i.id === over.id)?.status
    console.log('[DnD] targetStatus:', targetStatus, '| dragged.status:', dragged.status, '| project_key:', dragged.project_key)
    if (!targetStatus) { console.warn('[DnD] bailed: no targetStatus'); return }
    if (targetStatus === dragged.status) { console.warn('[DnD] bailed: same status'); return }
    if (!dragged.project_key) { console.warn('[DnD] bailed: no project_key'); return }
    updateStatus.mutate({ projectKey: dragged.project_key, identifier: dragged.identifier, status: targetStatus as Issue['status'] })
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="h-full overflow-auto bg-[var(--background)]">
        <div style={{ minWidth: BOARD_WIDTH }}>
          <StatusHeaderRow columns={STATUS_COLUMN_DEFS} counts={counts} />
          {swimlane === 'none'
            ? <ColumnGrid issues={issues} bandKey="_all" />
            : (
              <div className="flex flex-col">
                {rows.map(row => <SwimlaneBand key={row.key} row={row} swimlane={swimlane} />)}
              </div>
            )
          }
        </div>
      </div>
      <DragOverlay dropAnimation={{ duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
        {activeIssue ? <TaskCardContent issue={activeIssue} className="cursor-grabbing shadow-lg" /> : null}
      </DragOverlay>
    </DndContext>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function MyIssuesPage() {
  const [activeTab, setActiveTab] = useState<'tasks' | 'dashboard'>('dashboard')
  const [viewMode, setViewMode] = useState<'board' | 'sheet'>('board')
  const [swimlane, setSwimlane] = useState<SwimlaneKey>('none')
  const [showCreate, setShowCreate] = useState(false)
  const { data: rawIssues = [], isLoading, isError, error, refetch } = useMyIssues()
  const issues = rawIssues.filter(i => !i.parent_id)
  const { data: members = [] } = useMembers()
  const currentUserId = useAuthStore((s) => s.user?.id)
  const isPermissionError = isError && axios.isAxiosError(error) && error.response?.status === 403

  const swimlaneRows = getSwimlaneRows(issues, swimlane, members, currentUserId)

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-6">
        {/* Tab toggle */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5 rounded-lg bg-[var(--surface)] p-0.5">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'dashboard'
                  ? 'bg-[var(--background)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab('tasks')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                activeTab === 'tasks'
                  ? 'bg-[var(--background)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              My Tasks
            </button>
          </div>
          {activeTab === 'tasks' && !isLoading && (
            <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-xs font-medium text-[var(--text-muted)]">
              {issues.length}
            </span>
          )}
        </div>

        {/* New task button — only in tasks tab */}
        {activeTab === 'tasks' && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            <Plus size={13} />
            New task
          </button>
        )}

        {/* Board/sheet controls — only in tasks tab */}
        {activeTab === 'tasks' && (
          <div className="flex items-center gap-3">
            {viewMode === 'board' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">Swimlane</span>
                <select
                  value={swimlane}
                  onChange={e => setSwimlane(e.target.value as SwimlaneKey)}
                  className="select-app rounded-md border border-[var(--border)] bg-[var(--surface-hover)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                >
                  {SWIMLANE_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--background)]">
              <button
                onClick={() => setViewMode('board')}
                className={cn(
                  'px-3 py-1.5 text-[11px] font-medium transition-colors',
                  viewMode === 'board' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
                )}
              >
                Board
              </button>
              <button
                onClick={() => setViewMode('sheet')}
                className={cn(
                  'border-l border-[var(--border)] px-3 py-1.5 text-[11px] font-medium transition-colors',
                  viewMode === 'sheet' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
                )}
              >
                Sheet
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'dashboard' ? (
          <PersonalDashboard />
        ) : isLoading ? (
          <IssueListSkeleton />
        ) : isError && !isPermissionError ? (
          <EmptyState
            icon={<RefreshCw size={24} />}
            title="Failed to load your tasks"
            description="Something went wrong. Check your connection and try again."
            action={
              <button onClick={() => refetch()} className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]">
                <RefreshCw size={14} /> Retry
              </button>
            }
          />
        ) : issues.length === 0 ? (
          <EmptyState
            icon={<CircleUser size={28} />}
            title="No tasks assigned to you"
            description="Tasks assigned to you across all teams will appear here."
          />
        ) : viewMode === 'sheet' ? (
          <IssueSheetView issues={issues} showProject groupBy="status" />
        ) : (
          <UnifiedBoard issues={issues} swimlane={swimlane} rows={swimlaneRows} />
        )}
      </div>
      {showCreate && (
        <CreateIssueModal onClose={() => setShowCreate(false)} />
      )}
    </div>
  )
}
