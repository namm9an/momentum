import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { boardApi } from '../services/boardApi'
import { groupByWorkflowState, type BoardData } from '@/shared/lib/boardUtils'
import type { IssueFilters } from '@/modules/issue/services/issueApi'
import type { Issue, WorkflowState } from '@/shared/types/models'

const boardQueryKey = (projectKey: string) => ['issues', projectKey, 'board'] as const

export function useBoardIssues(projectKey: string, filters: IssueFilters = {}, states: WorkflowState[] = []) {
  const query = useQuery({
    queryKey: boardQueryKey(projectKey),
    queryFn: () => boardApi.getIssues(projectKey),
    enabled: !!projectKey,
  })

  const boardData: BoardData = useMemo(() => {
    let issues: Issue[] = (Array.isArray(query.data) ? query.data : []).filter(i => !i.parent_id && !i.is_triage)

    if (filters.priority) {
      const allowed = new Set(filters.priority.split(','))
      issues = issues.filter((i) => allowed.has(i.priority))
    }
    if (filters.status) {
      const allowed = new Set(filters.status.split(','))
      issues = issues.filter((i) => allowed.has(i.status))
    }
    if (filters.assignee_id) {
      const allowed = new Set(filters.assignee_id.split(','))
      issues = issues.filter((i) => i.assignee && allowed.has(i.assignee.id))
    }
    if (filters.search) {
      const q = filters.search.toLowerCase()
      issues = issues.filter((i) => i.title.toLowerCase().includes(q))
    }

    return groupByWorkflowState(issues, states)
  }, [query.data, filters.priority, filters.status, filters.assignee_id, filters.search, states])

  return { ...query, boardData }
}

export { boardQueryKey }
