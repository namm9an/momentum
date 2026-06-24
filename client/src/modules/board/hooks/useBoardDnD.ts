import { useState } from 'react'
import type { DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core'
import { arrayMove } from '@dnd-kit/sortable'
import type { Issue } from '@/shared/types/models'
import { generatePositionBetween } from '@/shared/lib/boardUtils'
import { useMoveIssue, useUpdateAnyIssue } from '@/modules/issue/hooks/useIssueMutations'
import { useSetIssueCycle } from '@/modules/cycle/hooks/useCycleMutations'
import { useUiStore } from '@/shared/stores/uiStore'
import type { BoardData } from '@/shared/lib/boardUtils'

function parseContainerId(containerId: string): { colId: string; swimlaneKey: string | null } {
  if (containerId.includes('__')) {
    const [colId, swimlaneKey] = containerId.split('__')
    return { colId, swimlaneKey }
  }
  return { colId: containerId, swimlaneKey: null }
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

function resolveOverColumnId(over: DragOverEvent['over'], validIds: Set<string>): string | null {
  if (!over) return null
  const fromSortable = over.data.current?.sortable?.containerId as string | undefined
  if (fromSortable) {
    const { colId } = parseContainerId(fromSortable)
    if (validIds.has(colId)) return colId
  }
  const { colId } = parseContainerId(over.id as string)
  if (validIds.has(colId)) return colId
  return null
}

function resolveActiveColumnId(active: DragStartEvent['active'], board: BoardData, validIds: Set<string>): string | null {
  const fromSortable = active.data.current?.sortable?.containerId as string | undefined
  if (fromSortable) {
    const { colId } = parseContainerId(fromSortable)
    if (validIds.has(colId)) return colId
  }
  for (const [colId, items] of Object.entries(board)) {
    if (items.some((i) => i.id === active.id)) return colId
  }
  return null
}

function resolveActiveSwimlaneKey(active: DragStartEvent['active']): string | null {
  const fromSortable = active.data.current?.sortable?.containerId as string | undefined
  if (fromSortable && fromSortable.includes('__')) {
    return fromSortable.split('__')[1]
  }
  return null
}

function resolveOverSwimlaneKey(over: DragOverEvent['over'], board: BoardData, swimlaneType: string): string | null {
  if (!over) return null
  const fromSortable = over.data.current?.sortable?.containerId as string | undefined
  if (fromSortable && fromSortable.includes('__')) {
    return fromSortable.split('__')[1]
  }
  if (over.id.toString().includes('__')) {
    return over.id.toString().split('__')[1]
  }
  const overId = over.id as string
  const overIssue = Object.values(board).flat().find((i) => i.id === overId)
  if (overIssue) {
    if (swimlaneType === 'assignee') return overIssue.assignee?.id ?? '__unassigned'
    if (swimlaneType === 'priority') return overIssue.priority ?? 'none'
    if (swimlaneType === 'estimate') return overIssue.estimate !== null ? String(overIssue.estimate) : '__none'
    if (swimlaneType === 'epic') return overIssue.epic_id ?? '__no_epic'
    if (swimlaneType === 'sprint') return overIssue.cycle_id ?? '__no_sprint'
    if (swimlaneType === 'due_date') return dueBucketKey(overIssue.due_date)
  }
  return null
}

export function useBoardDnD(
  projectKey: string,
  boardData: BoardData,
  setBoardData: (data: BoardData | null) => void,
  validColumnIds: Set<string>,
) {
  const [activeCard, setActiveCard] = useState<Issue | null>(null)
  const moveIssue = useMoveIssue(projectKey)
  const updateAnyIssue = useUpdateAnyIssue(projectKey)
  const setIssueCycle = useSetIssueCycle(projectKey)

  function handleDragStart(event: DragStartEvent) {
    const id = event.active.id as string
    const issue = Object.values(boardData).flat().find((i) => i.id === id)
    setActiveCard(issue ?? null)
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event
    if (!over) return

    const activeId = active.id as string
    const overId = over.id as string

    const activeColId = resolveActiveColumnId(active, boardData, validColumnIds)
    const overColId = resolveOverColumnId(over, validColumnIds)

    if (!activeColId || !overColId) return

    const swimlaneType = useUiStore.getState().boardSwimlane
    const activeSwimlaneKey = resolveActiveSwimlaneKey(active)
    const overSwimlaneKey = resolveOverSwimlaneKey(over, boardData, swimlaneType)

    if (activeColId === overColId && activeSwimlaneKey === overSwimlaneKey) return

    const activeCol = [...(boardData[activeColId] ?? [])]
    const overCol = activeColId === overColId ? activeCol : [...(boardData[overColId] ?? [])]

    const fromIdx = activeCol.findIndex((i) => i.id === activeId)
    if (fromIdx === -1) return

    const [item] = activeCol.splice(fromIdx, 1)
    const movedItem = { ...item }
    movedItem.workflow_state_id = overColId

    if (overSwimlaneKey && overSwimlaneKey !== activeSwimlaneKey) {
      if (swimlaneType === 'assignee') {
        const sampleIssue = Object.values(boardData).flat().find(i => i.assignee?.id === overSwimlaneKey)
        movedItem.assignee = overSwimlaneKey === '__unassigned' ? null : (sampleIssue?.assignee ?? {
          id: overSwimlaneKey,
          email: 'assigned@user.com',
          full_name: 'Team Member',
          avatar_url: '',
          created_at: ''
        })
      } else if (swimlaneType === 'priority') {
        movedItem.priority = overSwimlaneKey as any
      } else if (swimlaneType === 'estimate') {
        movedItem.estimate = overSwimlaneKey === '__none' ? null : Number(overSwimlaneKey)
      } else if (swimlaneType === 'epic') {
        movedItem.epic_id = overSwimlaneKey === '__no_epic' ? null : overSwimlaneKey
      } else if (swimlaneType === 'sprint') {
        movedItem.cycle_id = overSwimlaneKey === '__no_sprint' ? null : overSwimlaneKey
      } else if (swimlaneType === 'due_date') {
        const today = new Date()
        if (overSwimlaneKey === 'd_none') {
          movedItem.due_date = null
        } else if (overSwimlaneKey === 'd_today') {
          movedItem.due_date = today.toISOString().split('T')[0]
        } else if (overSwimlaneKey === 'd_overdue') {
          const yesterday = new Date(today)
          yesterday.setDate(today.getDate() - 1)
          movedItem.due_date = yesterday.toISOString().split('T')[0]
        } else if (overSwimlaneKey === 'd_this_week') {
          const fri = new Date(today)
          fri.setDate(today.getDate() + (5 - today.getDay()))
          movedItem.due_date = fri.toISOString().split('T')[0]
        } else if (overSwimlaneKey === 'd_later') {
          const fri = new Date(today)
          fri.setDate(today.getDate() + (5 - today.getDay()) + 7)
          movedItem.due_date = fri.toISOString().split('T')[0]
        }
      }
    }

    const toIdx = overCol.findIndex((i) => i.id === overId)
    if (toIdx === -1) {
      overCol.push(movedItem)
    } else {
      overCol.splice(toIdx, 0, movedItem)
    }

    if (activeColId === overColId) {
      setBoardData({ ...boardData, [activeColId]: overCol })
    } else {
      setBoardData({ ...boardData, [activeColId]: activeCol, [overColId]: overCol })
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveCard(null)

    if (!over) return

    const activeId = active.id as string
    const overId = over.id as string

    const activeIssue = Object.values(boardData).flat().find((i) => i.id === activeId)
    if (!activeIssue) return

    const swimlaneType = useUiStore.getState().boardSwimlane
    const activeColId = resolveActiveColumnId(active, boardData, validColumnIds)
    const overColId = resolveOverColumnId(over, validColumnIds)

    if (!activeColId || !overColId) return

    const overSwimlaneKey = resolveOverSwimlaneKey(over, boardData, swimlaneType)

    if (overSwimlaneKey !== null) {
      let changed = false
      let dataToUpdate: any = {}

      if (swimlaneType === 'assignee') {
        const currentAssigneeId = activeIssue.assignee?.id ?? '__unassigned'
        if (currentAssigneeId !== overSwimlaneKey) {
          dataToUpdate.assignee_id = overSwimlaneKey === '__unassigned' ? null : overSwimlaneKey
          changed = true
        }
      } else if (swimlaneType === 'priority') {
        const currentPriority = activeIssue.priority ?? 'none'
        if (currentPriority !== overSwimlaneKey) {
          dataToUpdate.priority = overSwimlaneKey
          changed = true
        }
      } else if (swimlaneType === 'estimate') {
        const currentEstimate = activeIssue.estimate !== null ? String(activeIssue.estimate) : '__none'
        if (currentEstimate !== overSwimlaneKey) {
          dataToUpdate.estimate = overSwimlaneKey === '__none' ? null : Number(overSwimlaneKey)
          changed = true
        }
      } else if (swimlaneType === 'epic') {
        const currentEpicId = activeIssue.epic_id ?? '__no_epic'
        if (currentEpicId !== overSwimlaneKey) {
          dataToUpdate.epic_id = overSwimlaneKey === '__no_epic' ? null : overSwimlaneKey
          changed = true
        }
      } else if (swimlaneType === 'sprint') {
        const currentCycleId = activeIssue.cycle_id ?? '__no_sprint'
        if (currentCycleId !== overSwimlaneKey) {
          const targetCycleId = overSwimlaneKey === '__no_sprint' ? null : overSwimlaneKey
          setIssueCycle.mutate({ identifier: activeIssue.identifier, cycleId: targetCycleId })
        }
      } else if (swimlaneType === 'due_date') {
        const currentBucket = dueBucketKey(activeIssue.due_date)
        if (currentBucket !== overSwimlaneKey) {
          const today = new Date()
          if (overSwimlaneKey === 'd_none') {
            dataToUpdate.due_date = null
          } else if (overSwimlaneKey === 'd_today') {
            dataToUpdate.due_date = today.toISOString().split('T')[0]
          } else if (overSwimlaneKey === 'd_overdue') {
            const yesterday = new Date(today)
            yesterday.setDate(today.getDate() - 1)
            dataToUpdate.due_date = yesterday.toISOString().split('T')[0]
          } else if (overSwimlaneKey === 'd_this_week') {
            const fri = new Date(today)
            fri.setDate(today.getDate() + (5 - today.getDay()))
            dataToUpdate.due_date = fri.toISOString().split('T')[0]
          } else if (overSwimlaneKey === 'd_later') {
            const fri = new Date(today)
            fri.setDate(today.getDate() + (5 - today.getDay()) + 7)
            dataToUpdate.due_date = fri.toISOString().split('T')[0]
          }
          changed = true
        }
      }

      if (changed) {
        updateAnyIssue.mutate({ identifier: activeIssue.identifier, data: dataToUpdate })
      }
    }

    // Use overColId (from the drop event) as the authoritative target column — avoids
    // stale-boardData issues where searching boardData returns the pre-dragover column.
    const targetColId = overColId
    const targetColItems = boardData[targetColId] ?? []

    const currentIdx = targetColItems.findIndex((i) => i.id === activeId)
    const overIdx = targetColItems.findIndex((i) => i.id === overId)

    let finalItems = targetColItems
    if (currentIdx !== -1 && overIdx !== -1 && currentIdx !== overIdx) {
      finalItems = arrayMove(targetColItems, currentIdx, overIdx)
      setBoardData({ ...boardData, [targetColId]: finalItems })
    }

    const finalIdx = finalItems.findIndex((i) => i.id === activeId)
    const before = finalIdx > 0 ? finalItems[finalIdx - 1].position : null
    const after = finalIdx !== -1 && finalIdx < finalItems.length - 1 ? finalItems[finalIdx + 1].position : null
    const newPosition = generatePositionBetween(before, after)

    moveIssue.mutate({
      identifier: activeIssue.identifier,
      workflow_state_id: targetColId,
      position: newPosition,
    })
  }

  return { activeCard, handleDragStart, handleDragOver, handleDragEnd }
}
