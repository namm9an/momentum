import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { MoreVertical, Trash2 } from 'lucide-react'
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'
import { cn } from '@/shared/lib/utils'
import type { Issue } from '@/shared/types/models'
import { MemberRole } from '@/shared/types/enums'
import { useDeleteIssue } from '@/modules/issue/hooks/useIssueMutations'
import { IssueContextMenu } from '@/modules/issue/components/IssueContextMenu'
import { useUiStore } from '@/shared/stores/uiStore'
import { useSelectionStore } from '@/shared/stores/selectionStore'
import { FavoriteButton } from '@/modules/favorites'
import { TaskCardContent } from '@/shared/components/board/TaskCardContent'

function isBlocked(issue: Issue): boolean {
  return (issue.relations ?? []).some(
    (r) => r.relation_type === 'blocked_by' || (r.relation_type === 'blocks' && r.direction === 'incoming'),
  )
}

function SelectSlot({ isSelected, onToggleSelect }: { isSelected: boolean; onToggleSelect: (e: React.MouseEvent) => void }) {
  return (
    <span className="flex size-3.5 items-center justify-center cursor-pointer" onClick={onToggleSelect}>
      <input
        type="checkbox"
        checked={isSelected}
        onChange={() => {}}
        className={cn(
          'size-3 cursor-pointer accent-[var(--accent)] transition-opacity',
          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
        )}
      />
    </span>
  )
}

function ActionsSlot({ issueId, onDelete }: { issueId: string; onDelete: () => void }) {
  return (
    <span className="flex items-center" onClick={(e) => e.stopPropagation()}>
      <FavoriteButton
        targetType="issue"
        targetId={issueId}
        size={11}
        className="opacity-0 transition-opacity group-hover:opacity-100 data-[favorited=true]:opacity-100"
      />
      <RoleGuard roles={[MemberRole.OWNER, MemberRole.ADMIN]}>
        <DropdownMenu>
          <DropdownMenu.Trigger className="cursor-pointer rounded p-0.5 opacity-0 transition-opacity hover:bg-[var(--surface-hover)] group-hover:opacity-100">
            <MoreVertical size={12} className="text-[var(--text-muted)]" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="right">
            <DropdownMenu.Item destructive onClick={onDelete}>
              <Trash2 size={12} />
              Delete
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      </RoleGuard>
    </span>
  )
}

export function BoardCard({
  issue,
  projectKey,
  focused = false,
  canDrag = true,
}: {
  issue: Issue
  projectKey: string
  focused?: boolean
  canDrag?: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id, disabled: !canDrag })
  const deleteIssue = useDeleteIssue(projectKey)
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const density = useUiStore((s) => s.boardDensity)
  const { selectedIds, toggle } = useSelectionStore()
  const isSelected = selectedIds.has(issue.identifier)
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null)

  return (
    <>
      <TaskCardContent
        ref={setNodeRef}
        issue={issue}
        density={density}
        showBlocked={isBlocked(issue)}
        showSubProgress
        topLeftSlot={<SelectSlot isSelected={isSelected} onToggleSelect={(e) => { e.stopPropagation(); toggle(issue.identifier) }} />}
        topRightSlot={<ActionsSlot issueId={issue.id} onDelete={() => deleteIssue.mutate(issue.identifier)} />}
        style={{ transform: CSS.Transform.toString(transform), transition }}
        {...attributes}
        {...listeners}
        tabIndex={0}
        data-issue-card={issue.identifier}
        onContextMenu={(e) => { e.preventDefault(); setMenuPos({ x: e.clientX, y: e.clientY }) }}
        onClick={() => setActiveIssueId(issue.identifier)}
        className={cn(
          canDrag ? 'cursor-grab' : 'cursor-pointer',
          isSelected
            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40'
            : focused
              ? 'border-[var(--accent)]/60 ring-2 ring-[var(--accent)]/30'
              : '',
          isDragging && 'opacity-30',
        )}
      />
      {menuPos && (
        <IssueContextMenu issue={issue} position={menuPos} onClose={() => setMenuPos(null)} />
      )}
    </>
  )
}

export function BoardCardOverlay({ issue }: { issue: Issue; projectKey?: string }) {
  return (
    <TaskCardContent
      issue={issue}
      showBlocked={isBlocked(issue)}
      showSubProgress
      className="cursor-grabbing shadow-[0_12px_32px_rgba(0,0,0,0.18)]"
      style={{ transform: 'rotate(2deg)' }}
    />
  )
}
