import { useState, useEffect, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core'
import { Kanban, RefreshCw } from 'lucide-react'
import { ErrorBoundary } from '@/shared/components/data/ErrorBoundary'
import { useKeyboardShortcut } from '@/shared/hooks/useKeyboardShortcut'
import { CreateIssueModal } from '@/modules/issue/components/CreateIssueModal'
import { useWorkflowStates } from '@/modules/project/hooks/useWorkflowStates'
import { useEpics } from '@/modules/epic/hooks/useEpics'
import { useCycles } from '@/modules/cycle/hooks/useCycles'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useBoardIssues } from '../hooks/useBoardIssues'
import { useBoardDnD } from '../hooks/useBoardDnD'
import { useBoardFilters } from '../hooks/useBoardFilters'
import { useBoardSocket } from '../hooks/useBoardSocket'
import { BoardColumn } from './BoardColumn'
import { BoardCardOverlay } from './BoardCard'
import { BoardHeader } from './BoardHeader'
import { BoardSkeleton } from './BoardSkeleton'
import { EmptyState } from '@/shared/components/data/EmptyState'
import { Avatar } from '@/shared/components/ui/Avatar'
import { useKeyboardNavigation } from '@/shared/hooks/useKeyboardNavigation'
import { useUiStore, type BoardSwimlane } from '@/shared/stores/uiStore'
import { useSelectionStore } from '@/shared/stores/selectionStore'
import { MemberRole } from '@/shared/types/enums'
import { COL_GAP, BOARD_PX, computeBoardWidth } from '@/shared/components/board/boardConfig'
import { StatusHeaderRow } from '@/shared/components/board/StatusHeaderRow'
import { SwimlaneBandShell } from '@/shared/components/board/SwimlaneBandShell'
import type { BoardColumnDef } from '@/shared/components/board/types'
import type { BoardData } from '@/shared/lib/boardUtils'
import type { Issue, WorkflowState, Epic } from '@/shared/types/models'
import type { Cycle } from '@/modules/cycle/services/cycleApi'

interface SwimlaneGroup {
  key: string
  label: string
  avatarUrl?: string
  color?: string
  columns: Record<string, Issue[]>
}

function dueBucketKey(due: string | null): string {
  if (!due) return 'd_none'
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const d = new Date(due); d.setHours(0, 0, 0, 0)
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000)
  if (diff < 0) return 'd_overdue'
  if (diff === 0) return 'd_today'
  if (diff <= 7) return 'd_this_week'
  return 'd_later'
}

function getSwimlaneGroups(
  boardData: BoardData,
  swimlane: BoardSwimlane,
  epics: Epic[],
  cycles: Cycle[],
  workflowStates: WorkflowState[],
  members: any[]
): SwimlaneGroup[] {
  const allIssues = Object.values(boardData).flat()

  const createEmptyColumns = () => {
    const cols: Record<string, Issue[]> = {}
    workflowStates.forEach(s => { cols[s.id] = [] })
    return cols
  }

  const groupsMap = new Map<string, { label: string; avatarUrl?: string; color?: string; columns: Record<string, Issue[]> }>()

  if (swimlane === 'none') {
    return [{ key: '_all', label: '', columns: boardData }]
  }

  if (swimlane === 'priority') {
    const PRIORITIES = [
      { key: 'urgent', label: 'Urgent', color: '#ef4444' },
      { key: 'high', label: 'High', color: '#f97316' },
      { key: 'medium', label: 'Medium', color: '#eab308' },
      { key: 'low', label: 'Low', color: '#3b82f6' },
      { key: 'none', label: 'No Priority', color: '#9ca3af' },
    ]
    PRIORITIES.forEach(p => groupsMap.set(p.key, { label: p.label, color: p.color, columns: createEmptyColumns() }))
  } else if (swimlane === 'estimate') {
    const uniqueEstimates = Array.from(new Set([
      ...allIssues.map(i => i.estimate).filter((e): e is number => e !== null && e !== undefined)
    ])).sort((a, b) => a - b)
    uniqueEstimates.forEach(e => {
      groupsMap.set(String(e), { label: `${e} ${e === 1 ? 'pt' : 'pts'}`, columns: createEmptyColumns() })
    })
    groupsMap.set('__none', { label: 'Not Estimated', columns: createEmptyColumns() })
  } else if (swimlane === 'due_date') {
    const DUE_BUCKETS = [
      { key: 'd_overdue',   label: 'Overdue' },
      { key: 'd_today',     label: 'Due Today' },
      { key: 'd_this_week', label: 'This Week' },
      { key: 'd_later',     label: 'Later' },
      { key: 'd_none',      label: 'No Due Date' },
    ]
    DUE_BUCKETS.forEach(b => groupsMap.set(b.key, { label: b.label, columns: createEmptyColumns() }))
  } else if (swimlane === 'epic') {
    epics.forEach(e => groupsMap.set(e.id, { label: e.name, color: e.color, columns: createEmptyColumns() }))
    groupsMap.set('__no_epic', { label: 'No Epic', color: '#9ca3af', columns: createEmptyColumns() })
  } else if (swimlane === 'sprint') {
    cycles.forEach(c => groupsMap.set(c.id, { label: c.name, columns: createEmptyColumns() }))
    groupsMap.set('__no_sprint', { label: 'No Sprint', columns: createEmptyColumns() })
  } else if (swimlane === 'assignee') {
    members.forEach(m => {
      groupsMap.set(m.user.id, {
        label: m.user.full_name || m.user.email,
        avatarUrl: m.user.avatar_url,
        columns: createEmptyColumns(),
      })
    })
    allIssues.forEach(issue => {
      if (issue.assignee && !groupsMap.has(issue.assignee.id)) {
        groupsMap.set(issue.assignee.id, {
          label: issue.assignee.full_name || issue.assignee.email,
          avatarUrl: issue.assignee.avatar_url,
          columns: createEmptyColumns(),
        })
      }
    })
    // Unassigned is a first-class state — group created here, filtered out below if empty
    groupsMap.set('__unassigned', { label: 'Unassigned', columns: createEmptyColumns() })
  }

  allIssues.forEach(issue => {
    let key = '_all'
    if (swimlane === 'assignee') {
      key = issue.assignee ? issue.assignee.id : '__unassigned'
    }
    else if (swimlane === 'priority') key = issue.priority || 'none'
    else if (swimlane === 'estimate') key = issue.estimate !== null && issue.estimate !== undefined ? String(issue.estimate) : '__none'
    else if (swimlane === 'due_date') key = dueBucketKey(issue.due_date)
    else if (swimlane === 'epic') key = issue.epic_id || '__no_epic'
    else if (swimlane === 'sprint') key = issue.cycle_id || '__no_sprint'

    if (!groupsMap.has(key)) groupsMap.set(key, { label: '', columns: createEmptyColumns() })
    const group = groupsMap.get(key)!
    if (issue.workflow_state_id && group.columns[issue.workflow_state_id]) {
      group.columns[issue.workflow_state_id].push(issue)
    }
  })

  const groupsList: SwimlaneGroup[] = Array.from(groupsMap.entries()).map(([key, value]) => ({
    key,
    label: value.label,
    avatarUrl: value.avatarUrl,
    color: value.color,
    columns: value.columns,
  }))

  if (swimlane === 'assignee') {
    groupsList.sort((a, b) => {
      if (a.key === '__unassigned') return 1
      if (b.key === '__unassigned') return -1
      return a.label.localeCompare(b.label)
    })
  }

  if (swimlane !== 'priority' && swimlane !== 'due_date') {
    return groupsList.filter(g => Object.values(g.columns).some(arr => arr.length > 0))
  }

  return groupsList
}

// ── Column grid + band (shared visual language) ─────────────────────────────────

function TeamsColumnGrid({
  group, workflowStates, projectKey, focusedId, canDrag, inBand,
}: {
  group: SwimlaneGroup
  workflowStates: WorkflowState[]
  projectKey: string
  focusedId?: string | null
  canDrag: boolean
  inBand: boolean
}) {
  return (
    <div className="flex" style={{ gap: COL_GAP, paddingLeft: BOARD_PX, paddingRight: BOARD_PX, paddingTop: 12, paddingBottom: 12 }}>
      {workflowStates.map((state) => (
        <BoardColumn
          key={state.id}
          workflowState={state}
          swimlaneKey={group.key}
          issues={group.columns[state.id] ?? []}
          projectKey={projectKey}
          focusedId={focusedId}
          canDrag={canDrag}
          inBand={inBand}
        />
      ))}
    </div>
  )
}

function TeamsBand({
  group, columnDefs, workflowStates, projectKey, focusedId, canDrag, swimlaneType, boardWidth,
}: {
  group: SwimlaneGroup
  columnDefs: BoardColumnDef[]
  workflowStates: WorkflowState[]
  projectKey: string
  focusedId?: string | null
  canDrag: boolean
  swimlaneType: BoardSwimlane
  boardWidth: number
}) {
  const isNone = swimlaneType === 'none'
  const storageKey = `momentum.swimlane_collapsed.${swimlaneType}.${group.key}`
  const [collapsed, setCollapsed] = useState(() => !isNone && localStorage.getItem(storageKey) === 'true')

  const toggle = () => setCollapsed((prev) => {
    const next = !prev
    localStorage.setItem(storageKey, String(next))
    return next
  })

  if (isNone) {
    return (
      <TeamsColumnGrid
        group={group}
        workflowStates={workflowStates}
        projectKey={projectKey}
        focusedId={focusedId}
        canDrag={canDrag}
        inBand={false}
      />
    )
  }

  const groupIssues = Object.values(group.columns).flat()
  const totalPts = groupIssues.reduce((s, i) => s + (i.estimate ?? 0), 0)
  const columnCounts: Record<string, number> = {}
  workflowStates.forEach((s) => { columnCounts[s.id] = group.columns[s.id]?.length ?? 0 })

  const avatar = swimlaneType === 'assignee'
    ? <Avatar src={group.avatarUrl} name={group.label} size="sm" className="ring-1 ring-[var(--border)]" />
    : undefined

  return (
    <SwimlaneBandShell
      label={group.label}
      count={groupIssues.length}
      totalPts={totalPts}
      columns={columnDefs}
      columnCounts={columnCounts}
      collapsed={collapsed}
      onToggle={toggle}
      width={boardWidth}
      avatar={avatar}
    >
      <TeamsColumnGrid
        group={group}
        workflowStates={workflowStates}
        projectKey={projectKey}
        focusedId={focusedId}
        canDrag={canDrag}
        inBand
      />
    </SwimlaneBandShell>
  )
}

export function BoardView() {
  const { key: projectKey = '' } = useParams<{ key: string }>()
  const { apiFilters } = useBoardFilters()
  const qc = useQueryClient()
  const [showCreateModal, setShowCreateModal] = useState(false)
  const { activeIssueId, setActiveIssueId, boardSwimlane } = useUiStore()
  const { data: epics = [] } = useEpics(projectKey)
  const { data: cycles = [] } = useCycles(projectKey)
  const { data: members = [] } = useMembers()
  const { toggle } = useSelectionStore()
  const role = useMyRole()
  const canDrag = role === MemberRole.OWNER || role === MemberRole.ADMIN
  useBoardSocket(projectKey)
  useKeyboardShortcut('c', () => setShowCreateModal(true))

  useEffect(() => {
    qc.removeQueries({ queryKey: ['issues', projectKey] })
  }, [projectKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data: workflowStates = [] } = useWorkflowStates(projectKey)
  const { boardData: serverBoard, isLoading, isError, refetch } = useBoardIssues(
    projectKey,
    apiFilters,
    workflowStates,
  )

  const [localBoard, setLocalBoard] = useState<BoardData | null>(null)
  const activeBoardData: BoardData = localBoard ?? serverBoard

  const validColumnIds = useMemo(
    () => new Set(workflowStates.map((s) => s.id)),
    [workflowStates],
  )

  const { activeCard, handleDragStart, handleDragOver, handleDragEnd } = useBoardDnD(
    projectKey,
    activeBoardData,
    setLocalBoard,
    validColumnIds,
  )

  function onDragEnd(event: Parameters<typeof handleDragEnd>[0]) {
    handleDragEnd(event)
    setLocalBoard(null)
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )

  const allBoardIds = workflowStates.flatMap((s) =>
    (activeBoardData[s.id] ?? []).map((i) => i.identifier),
  )
  const { focusedId } = useKeyboardNavigation({
    ids: allBoardIds,
    enabled: !activeIssueId && !showCreateModal,
    onOpen: setActiveIssueId,
    onToggleSelect: toggle,
  })

  useEffect(() => {
    if (!focusedId) return
    document.querySelector(`[data-issue-card="${focusedId}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [focusedId])

  const swimlaneGroups = useMemo(() => {
    return getSwimlaneGroups(activeBoardData, boardSwimlane, epics, cycles, workflowStates, members)
  }, [activeBoardData, boardSwimlane, epics, cycles, workflowStates, members])

  const columnDefs: BoardColumnDef[] = useMemo(
    () => workflowStates.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      icon: <span className="inline-block size-2 rounded-full" style={{ backgroundColor: s.color }} />,
    })),
    [workflowStates],
  )

  if (isLoading) return <BoardSkeleton />
  if (isError) return (
    <EmptyState
      icon={<RefreshCw size={24} />}
      title="Failed to load board"
      description="Something went wrong fetching issues. Check your connection and try again."
      action={
        <button
          onClick={() => refetch()}
          className="flex items-center gap-1.5 rounded-md border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
        >
          <RefreshCw size={14} />
          Retry
        </button>
      }
    />
  )

  const totalIssues = workflowStates.reduce(
    (sum, s) => sum + (activeBoardData[s.id]?.length ?? 0),
    0,
  )

  const headerCounts: Record<string, { count: number; pts: number }> = {}
  workflowStates.forEach((s) => {
    const arr = activeBoardData[s.id] ?? []
    headerCounts[s.id] = { count: arr.length, pts: arr.reduce((sum, i) => sum + (i.estimate ?? 0), 0) }
  })

  const boardWidth = computeBoardWidth(workflowStates.length)

  return (
    <>
    <div className="flex h-full flex-col overflow-hidden">
      <div className="px-6 pt-4 pb-2">
        <BoardHeader projectKey={projectKey} onCreateTask={() => setShowCreateModal(true)} />
      </div>

      {totalIssues === 0 ? (
        <EmptyState
          icon={<Kanban size={24} />}
          title="No tasks yet"
          description="Press C to create your first task."
          illustration="tasks"
        />
      ) : (
        <ErrorBoundary>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={onDragEnd}
          >
            <div className="flex-1 overflow-auto bg-[var(--background)]">
              <div style={{ minWidth: boardWidth }}>
                <StatusHeaderRow columns={columnDefs} counts={headerCounts} />
                <div className="flex flex-col">
                  {swimlaneGroups.map((group) => (
                    <TeamsBand
                      key={group.key}
                      group={group}
                      columnDefs={columnDefs}
                      workflowStates={workflowStates}
                      projectKey={projectKey}
                      focusedId={focusedId}
                      canDrag={canDrag}
                      swimlaneType={boardSwimlane}
                      boardWidth={boardWidth}
                    />
                  ))}
                </div>
              </div>
            </div>

            <DragOverlay dropAnimation={{ duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
              {activeCard ? <BoardCardOverlay issue={activeCard} /> : null}
            </DragOverlay>
          </DndContext>
        </ErrorBoundary>
      )}
    </div>

    {showCreateModal && (
      <CreateIssueModal
        projectKey={projectKey}
        onClose={() => setShowCreateModal(false)}
      />
    )}
    </>
  )
}
