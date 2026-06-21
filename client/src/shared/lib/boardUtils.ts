import type { Issue, WorkflowState } from '@/shared/types/models'

// Keyed by workflow_state_id (UUID string)
export type BoardData = Record<string, Issue[]>

export function groupByWorkflowState(issues: unknown, states: WorkflowState[]): BoardData {
  const empty = (): BoardData =>
    states.reduce<BoardData>((acc, s) => { acc[s.id] = []; return acc }, {})

  if (!Array.isArray(issues) || states.length === 0) return empty()

  const groups = empty()
  // Fallback bucket: first backlog-type state, or just first state
  const fallbackId = (states.find(s => s.type === 'backlog') ?? states[0]).id

  for (const issue of issues as Issue[]) {
    const key = issue.workflow_state_id && groups[issue.workflow_state_id] !== undefined
      ? issue.workflow_state_id
      : fallbackId
    groups[key].push(issue)
  }

  for (const key of Object.keys(groups)) {
    groups[key].sort((a, b) => (a.position ?? '').localeCompare(b.position ?? ''))
  }
  return groups
}

export interface MoveBoardItemParams {
  activeId: string
  overId: string | null
  activeColumnId: string
  overColumnId: string
}

export function moveBoardItem(board: BoardData, params: MoveBoardItemParams): BoardData {
  const { activeId, overId, activeColumnId, overColumnId } = params
  const next: BoardData = { ...board }
  next[activeColumnId] = [...(board[activeColumnId] ?? [])]
  next[overColumnId] = [...(board[overColumnId] ?? [])]

  const fromIdx = next[activeColumnId].findIndex((i) => i.id === activeId)
  if (fromIdx === -1) return board

  const [item] = next[activeColumnId].splice(fromIdx, 1)
  const moved = { ...item, workflow_state_id: overColumnId }

  if (overId) {
    const toIdx = next[overColumnId].findIndex((i) => i.id === overId)
    if (toIdx === -1) {
      next[overColumnId].push(moved)
    } else {
      next[overColumnId].splice(toIdx, 0, moved)
    }
  } else {
    next[overColumnId].push(moved)
  }

  return next
}

// Minimal fractional index on the client side
export function generatePositionBetween(before: string | null, after: string | null): string {
  const start = before ?? 'a0'
  const end = after ?? 'z9'

  if (start >= end) return start + 'a'

  const mid = midString(start, end)
  return mid || start + 'a'
}

function midString(prev: string, next: string): string {
  let p = 0
  let n = 0
  let pos = 0

  for (; pos < Math.max(prev.length, next.length); pos++) {
    const pc = pos < prev.length ? prev.charCodeAt(pos) : 96
    const nc = pos < next.length ? next.charCodeAt(pos) : 123

    if (pc === nc) {
      p = p * 27 + (pc - 96)
      n = n * 27 + (nc - 96)
    } else {
      p = p * 27 + (pc - 96)
      n = n * 27 + (nc - 96)
      break
    }
  }

  let mid = Math.ceil((p + n) / 2)
  let result = ''
  for (let i = pos; i >= 0; i--) {
    const digit = mid % 27
    result = String.fromCharCode(digit + 96) + result
    mid = Math.floor(mid / 27)
  }
  return result.replace(/^`+/, '') || prev + 'n'
}
