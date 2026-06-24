import { useMemo } from 'react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useDroppable } from '@dnd-kit/core'
import { FolderGit2 } from 'lucide-react'
import type { Issue, WorkflowState } from '@/shared/types/models'
import { cn } from '@/shared/lib/utils'
import { BoardCard } from './BoardCard'
import { useUiStore } from '@/shared/stores/uiStore'
import { COL_W } from '@/shared/components/board/boardConfig'
import { EmptyColumn } from '@/shared/components/board/EmptyColumn'

interface Props {
  workflowState: WorkflowState
  swimlaneKey: string
  issues: Issue[]
  projectKey: string
  focusedId?: string | null
  canDrag?: boolean
  inBand?: boolean
}

export function BoardColumn({ workflowState, swimlaneKey, issues, projectKey, focusedId, canDrag = true, inBand = false }: Props) {
  const containerId = `${workflowState.id}__${swimlaneKey}`
  const { setNodeRef, isOver } = useDroppable({ id: containerId })
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)

  const groupedItems = useMemo(() => {
    const parentGroups: Record<string, { parentId: string; parentIdentifier: string; parentTitle: string; subIssues: Issue[] }> = {}
    const standaloneIssues: Issue[] = []
    const subIssueIds = new Set<string>()

    issues.forEach((issue) => {
      if (issue.parent_id && issue.parent) {
        const pId = issue.parent_id
        if (!parentGroups[pId]) {
          parentGroups[pId] = {
            parentId: pId,
            parentIdentifier: issue.parent.identifier,
            parentTitle: issue.parent.title,
            subIssues: [],
          }
        }
        parentGroups[pId].subIssues.push(issue)
        subIssueIds.add(issue.id)
      }
    })

    issues.forEach((issue) => {
      if (subIssueIds.has(issue.id)) return
      if (parentGroups[issue.id]) return
      standaloneIssues.push(issue)
    })

    const items: (
      | { type: 'standalone'; issue: Issue }
      | { type: 'parent_group'; parentId: string; parentIdentifier: string; parentTitle: string; subIssues: Issue[] }
    )[] = []

    standaloneIssues.forEach((issue) => items.push({ type: 'standalone', issue }))
    Object.values(parentGroups).forEach((group) => items.push({ type: 'parent_group', ...group }))

    return items
  }, [issues])

  return (
    <SortableContext
      id={containerId}
      items={issues.map((i) => i.id)}
      strategy={verticalListSortingStrategy}
    >
      <div
        ref={setNodeRef}
        style={{ width: COL_W }}
        className={cn(
          'flex shrink-0 flex-col gap-3 rounded-lg transition-colors',
          isOver && 'bg-[var(--accent)]/5 ring-1 ring-[var(--accent)]/30',
        )}
      >
        {issues.length === 0 ? (
          <EmptyColumn inBand={inBand} />
        ) : (
          groupedItems.map((item) => {
            if (item.type === 'standalone') {
              return (
                <BoardCard
                  key={item.issue.id}
                  issue={item.issue}
                  projectKey={projectKey}
                  focused={focusedId === item.issue.identifier}
                  canDrag={canDrag}
                />
              )
            }

            return (
              <div
                key={item.parentId}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2"
              >
                <div
                  onClick={() => setActiveIssueId(item.parentIdentifier)}
                  className="flex items-center gap-1.5 cursor-pointer text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors select-none"
                >
                  <FolderGit2 size={11} className="shrink-0" />
                  <span className="font-mono">{item.parentIdentifier}</span>
                  <span className="truncate max-w-[150px]">{item.parentTitle}</span>
                </div>

                <div className="pl-2 border-l border-dashed border-[var(--border)] ml-1.5 space-y-2 mt-1">
                  {item.subIssues.map((subIssue) => (
                    <BoardCard
                      key={subIssue.id}
                      issue={subIssue}
                      projectKey={projectKey}
                      focused={focusedId === subIssue.identifier}
                      canDrag={canDrag}
                    />
                  ))}
                </div>
              </div>
            )
          })
        )}
      </div>
    </SortableContext>
  )
}
