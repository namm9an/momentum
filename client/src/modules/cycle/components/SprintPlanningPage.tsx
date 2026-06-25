import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Zap, GripVertical, Users } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import { queryKeys } from '@/shared/lib/queryClient'
import { issueApi } from '@/modules/issue/services/issueApi'
import { useUpdateIssue } from '@/modules/issue/hooks/useIssueMutations'
import { useSetIssueCycle } from '../hooks/useCycleMutations'
import { useVelocity } from '@/modules/reports/hooks/useReports'
import { cn } from '@/shared/lib/utils'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { MemberRole } from '@/shared/types/enums'
import type { Issue } from '@/shared/types/models'

type Panel = 'backlog' | 'sprint'

// ─── Per-person capacity strip ───────────────────────────────────────────────

function CapacityStrip({ sprintIssues, avgVelocity }: { sprintIssues: Issue[]; avgVelocity: number | null }) {
  const byAssignee = new Map<string, { name: string; points: number }>()
  for (const issue of sprintIssues) {
    const id = issue.assignee?.id ?? 'unassigned'
    const name = issue.assignee
      ? (issue.assignee.full_name || issue.assignee.email).split(' ')[0]
      : 'Unassigned'
    const entry = byAssignee.get(id) ?? { name, points: 0 }
    entry.points += issue.estimate ?? 0
    byAssignee.set(id, entry)
  }

  const entries = [...byAssignee.entries()].sort((a, b) => b[1].points - a[1].points)
  if (entries.length === 0) return null

  const assignedCount = entries.filter(([id]) => id !== 'unassigned').length
  const perPerson = avgVelocity != null && assignedCount > 0 ? avgVelocity / assignedCount : null
  const maxPoints = Math.max(...entries.map(([, e]) => e.points), 1)

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[var(--border)] px-6 py-2">
      <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
        <Users size={11} />
        Load
      </span>
      {entries.map(([id, e]) => {
        const over = perPerson != null && id !== 'unassigned' && e.points > perPerson * 1.2
        return (
          <span key={id} className="flex items-center gap-1.5 text-[11px]">
            <span className={cn(over ? 'text-amber-500 font-medium' : 'text-[var(--text-secondary)]')}>
              {e.name}
              {over && ' ⚠'}
            </span>
            <span className="flex h-1.5 w-14 overflow-hidden rounded-full bg-[var(--surface-hover)]">
              <span
                className={cn('h-full rounded-full', over ? 'bg-amber-500' : 'bg-[var(--accent)]')}
                style={{ width: `${(e.points / maxPoints) * 100}%` }}
              />
            </span>
            <span className="tabular-nums text-[var(--text-muted)]">{e.points}pt</span>
          </span>
        )
      })}
    </div>
  )
}

// ─── Inline-editable estimate chip ───────────────────────────────────────────

function EstimateChip({ projectKey, issue }: { projectKey: string; issue: Issue }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(issue.estimate ?? ''))
  const { mutate: updateIssue } = useUpdateIssue(projectKey, issue.identifier)

  function save() {
    const n = draft === '' ? null : Number(draft)
    if (n !== issue.estimate && (n === null || (!Number.isNaN(n) && n >= 0))) {
      updateIssue({ estimate: n })
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        min={0}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') setEditing(false)
        }}
        className="w-12 shrink-0 rounded border border-[var(--accent)]/50 bg-transparent px-1 py-0.5 text-[11px] text-[var(--text-primary)] outline-none"
      />
    )
  }

  return (
    <button
      onClick={(e) => { e.stopPropagation(); setDraft(String(issue.estimate ?? '')); setEditing(true) }}
      className="shrink-0 rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
      title="Click to edit estimate"
    >
      {issue.estimate != null ? `${issue.estimate}pt` : '—'}
    </button>
  )
}

// ─── Draggable planning row ──────────────────────────────────────────────────

function PlanningIssueRow({ issue, panel, projectKey, selected, onToggleSelect, action, onAction, disabled }: {
  issue: Issue
  panel: Panel
  projectKey: string
  selected: boolean
  onToggleSelect: () => void
  action: 'add' | 'remove'
  onAction: () => void
  disabled?: boolean
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: issue.identifier,
    data: { from: panel },
    disabled,
  })

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      className={cn(
        'group flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-2.5 transition-colors hover:bg-[var(--surface-hover)]',
        selected && 'bg-[var(--accent)]/5',
        isDragging && 'opacity-30',
      )}
    >
      {!disabled && (
        <span
          {...listeners}
          className="shrink-0 cursor-grab text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100"
        >
          <GripVertical size={13} />
        </span>
      )}
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggleSelect}
        onClick={(e) => e.stopPropagation()}
        className="size-3.5 shrink-0 cursor-pointer accent-[var(--accent)]"
      />
      <span className="w-16 shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
        {issue.identifier}
      </span>
      <span className="line-clamp-1 flex-1 text-sm text-[var(--text-primary)]">{issue.title}</span>
      <EstimateChip projectKey={projectKey} issue={issue} />
      <button
        onClick={onAction}
        disabled={disabled}
        className={cn(
          'shrink-0 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30',
          action === 'add'
            ? 'text-emerald-400 hover:bg-emerald-500/15'
            : 'text-red-400 hover:bg-red-500/15',
        )}
        title={action === 'add' ? 'Add to sprint' : 'Remove from sprint'}
      >
        {action === 'add' ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
      </button>
    </div>
  )
}

// ─── Droppable panel ─────────────────────────────────────────────────────────

function PlanningPanel({ id, title, meta, bulkLabel, onBulk, children, className }: {
  id: Panel
  title: string
  meta: string
  bulkLabel: string | null
  onBulk: () => void
  children: React.ReactNode
  className?: string
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex h-11 items-center justify-between border-b border-[var(--border)] px-4">
        <span className="text-sm font-medium text-[var(--text-primary)]">{title}</span>
        <div className="flex items-center gap-2">
          {bulkLabel && (
            <button
              onClick={onBulk}
              className="rounded-md bg-[var(--accent)] px-2 py-1 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
            >
              {bulkLabel}
            </button>
          )}
          <span className="text-xs text-[var(--text-muted)]">{meta}</span>
        </div>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          'flex-1 overflow-y-auto transition-colors',
          isOver && 'bg-[var(--accent)]/5 outline-dashed outline-1 -outline-offset-2 outline-[var(--accent)]/40',
        )}
      >
        {children}
      </div>
    </div>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function SprintPlanningPage() {
  const { key = '', cycleId = '' } = useParams<{ key: string; cycleId: string }>()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [activeDrag, setActiveDrag] = useState<Issue | null>(null)

  const { data: backlogIssues = [] } = useQuery({
    queryKey: queryKeys.issues.all(key, { cycle: 'none' }),
    queryFn: () => issueApi.list(key, { cycle: 'none' }),
    enabled: !!key,
  })

  const { data: sprintIssues = [] } = useQuery({
    queryKey: queryKeys.issues.all(key, { cycle: cycleId }),
    queryFn: () => issueApi.list(key, { cycle: cycleId }),
    enabled: !!key && !!cycleId,
  })

  const { data: velocityData } = useVelocity(key)

  const avgVelocity =
    velocityData && velocityData.length > 0
      ? Math.round(
          velocityData.reduce((sum, v) => sum + (v.completed_points ?? 0), 0) /
            velocityData.length,
        )
      : null

  const totalPoints = (sprintIssues as Issue[]).reduce(
    (sum, issue) => sum + (issue.estimate ?? 0),
    0,
  )

  const setCycleMutation = useSetIssueCycle(key)
  const canManageSprint = useMyRole() !== MemberRole.MEMBER
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const backlog = backlogIssues as Issue[]
  const sprint = sprintIssues as Issue[]
  const allIssues = [...backlog, ...sprint]

  function toggleSelect(identifier: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(identifier)) next.delete(identifier)
      else next.add(identifier)
      return next
    })
  }

  function moveIssues(identifiers: string[], to: Panel) {
    if (!canManageSprint) return
    identifiers.forEach((identifier) =>
      setCycleMutation.mutate({ identifier, cycleId: to === 'sprint' ? cycleId : null }),
    )
    setSelected((prev) => {
      const next = new Set(prev)
      identifiers.forEach((i) => next.delete(i))
      return next
    })
  }

  function handleDragStart(e: DragStartEvent) {
    setActiveDrag(allIssues.find((i) => i.identifier === e.active.id) ?? null)
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveDrag(null)
    const over = e.over?.id as Panel | undefined
    const from = e.active.data.current?.from as Panel | undefined
    const identifier = String(e.active.id)
    if (!over || !from || over === from) return
    // Dragging a selected row carries the whole selection in that panel
    const panelIds = (from === 'backlog' ? backlog : sprint).map((i) => i.identifier)
    const group = selected.has(identifier)
      ? panelIds.filter((i) => selected.has(i))
      : [identifier]
    moveIssues(group, over)
  }

  const backlogSelected = backlog.filter((i) => selected.has(i.identifier)).length
  const sprintSelected = sprint.filter((i) => selected.has(i.identifier)).length
  const dragCount = activeDrag && selected.has(activeDrag.identifier)
    ? Math.max(1, [...selected].length)
    : 1

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              to={`/app/projects/${key}/cycles/${cycleId}`}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ArrowLeft size={16} />
            </Link>
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">Sprint Planning</h1>
            <span className="hidden text-xs text-[var(--text-muted)] sm:block">
              drag tasks across, or select several and add in one click
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <Zap size={14} />
              <span>{totalPoints} pts committed</span>
              {avgVelocity != null && (
                <span
                  className={cn(
                    'ml-1 rounded-full px-2 py-0.5 text-xs',
                    totalPoints > avgVelocity * 1.2
                      ? 'bg-red-500/15 text-red-400'
                      : totalPoints > avgVelocity
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-emerald-500/15 text-emerald-400',
                  )}
                >
                  avg {avgVelocity} pts
                </span>
              )}
            </div>
          </div>
        </div>

        <CapacityStrip sprintIssues={sprint} avgVelocity={avgVelocity} />

        {/* Two panels */}
        <div className="flex flex-1 overflow-hidden">
          <PlanningPanel
            id="backlog"
            title="Backlog"
            meta={`${backlog.length} tasks`}
            bulkLabel={canManageSprint && backlogSelected > 0 ? `Add ${backlogSelected} to sprint →` : null}
            onBulk={() => moveIssues(backlog.filter((i) => selected.has(i.identifier)).map((i) => i.identifier), 'sprint')}
            className="w-1/2 border-r border-[var(--border)]"
          >
            {backlog.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-sm text-[var(--text-muted)]">
                Backlog is empty
              </div>
            ) : (
              backlog.map((issue) => (
                <PlanningIssueRow
                  key={issue.id}
                  issue={issue}
                  panel="backlog"
                  projectKey={key}
                  selected={selected.has(issue.identifier)}
                  onToggleSelect={() => toggleSelect(issue.identifier)}
                  action="add"
                  onAction={() => moveIssues([issue.identifier], 'sprint')}
                  disabled={setCycleMutation.isPending || !canManageSprint}
                />
              ))
            )}
          </PlanningPanel>

          <PlanningPanel
            id="sprint"
            title="This Sprint"
            meta={`${sprint.length} tasks · ${totalPoints} pts`}
            bulkLabel={canManageSprint && sprintSelected > 0 ? `← Remove ${sprintSelected}` : null}
            onBulk={() => moveIssues(sprint.filter((i) => selected.has(i.identifier)).map((i) => i.identifier), 'backlog')}
            className="w-1/2"
          >
            {sprint.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-sm text-[var(--text-muted)]">
                Drag tasks here to plan the sprint
              </div>
            ) : (
              sprint.map((issue) => (
                <PlanningIssueRow
                  key={issue.id}
                  issue={issue}
                  panel="sprint"
                  projectKey={key}
                  selected={selected.has(issue.identifier)}
                  onToggleSelect={() => toggleSelect(issue.identifier)}
                  action="remove"
                  onAction={() => moveIssues([issue.identifier], 'backlog')}
                  disabled={setCycleMutation.isPending || !canManageSprint}
                />
              ))
            )}
          </PlanningPanel>
        </div>
      </div>

      <DragOverlay dropAnimation={{ duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
        {activeDrag && (
          <div className="flex items-center gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--surface)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.18)]" style={{ transform: 'rotate(1deg)' }}>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">{activeDrag.identifier}</span>
            <span className="max-w-[240px] truncate text-sm text-[var(--text-primary)]">{activeDrag.title}</span>
            {dragCount > 1 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {dragCount}
              </span>
            )}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
