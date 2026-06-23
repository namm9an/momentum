import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  ChevronLeft, ChevronRight, Copy, Link2, Trash2, CircleDot, Flag, UserCircle,
  AlertCircle, ArrowUp, ArrowDown, Minus, MoreHorizontal,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/shared/lib/utils'
import { IssuePriority, MemberRole } from '@/shared/types/enums'
import type { Issue } from '@/shared/types/models'
import { useWorkflowStates } from '@/modules/project/hooks/useWorkflowStates'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import { useUpdateIssue, useDeleteIssue } from '../hooks/useIssueMutations'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'

const PRIORITY_OPTIONS: { value: IssuePriority; label: string; icon: React.ReactNode }[] = [
  { value: IssuePriority.URGENT, label: 'Urgent', icon: <AlertCircle size={13} className="text-red-500" /> },
  { value: IssuePriority.HIGH, label: 'High', icon: <ArrowUp size={13} className="text-orange-400" /> },
  { value: IssuePriority.MEDIUM, label: 'Medium', icon: <Minus size={13} className="text-yellow-400" /> },
  { value: IssuePriority.LOW, label: 'Low', icon: <ArrowDown size={13} className="text-blue-400" /> },
  { value: IssuePriority.NONE, label: 'No priority', icon: <MoreHorizontal size={13} className="text-[var(--text-muted)]" /> },
]

type MenuView = 'root' | 'status' | 'priority' | 'assignee'

interface Props {
  issue: Issue
  position: { x: number; y: number }
  onClose: () => void
}

function MenuButton({ children, onClick, destructive }: {
  children: React.ReactNode
  onClick: () => void
  destructive?: boolean
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded px-2.5 py-1.5 text-left text-[13px] transition-colors',
        destructive
          ? 'text-red-500 hover:bg-red-500/10'
          : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]',
      )}
    >
      {children}
    </button>
  )
}

/** Right-click menu for a task — works from board cards and list rows. */
export function IssueContextMenu({ issue, position, onClose }: Props) {
  const projectKey = issue.identifier.replace(/-\d+$/, '')
  const [view, setView] = useState<MenuView>('root')

  const { data: workflowStates = [] } = useWorkflowStates(projectKey)
  const { data: members = [] } = useMembers()
  const { mutate: updateIssue } = useUpdateIssue(projectKey, issue.identifier)
  const { mutate: deleteIssue } = useDeleteIssue(projectKey)
  const myRole = useMyRole()
  const currentUserId = useAuthStore((s) => s.user?.id)
  // Members may only change status of issues assigned to them (matches backend guard)
  const canChangeStatus = myRole !== MemberRole.MEMBER || issue.assignee?.id === currentUserId

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const left = Math.min(position.x, window.innerWidth - 240)
  const top = Math.min(position.y, window.innerHeight - 340)

  function apply(data: Parameters<typeof updateIssue>[0]) {
    updateIssue(data)
    onClose()
  }

  function copy(text: string, message: string) {
    void navigator.clipboard.writeText(text)
    toast.success(message)
    onClose()
  }

  const taskUrl = `${window.location.origin}/app/projects/${projectKey}/board?task=${issue.identifier}`

  return createPortal(
    <>
      <div className="fixed inset-0 z-[80]" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose() }} />
      <div
        className="fixed z-[90] w-56 rounded-lg border border-[var(--border)] bg-[var(--background)] p-1 shadow-2xl animate-in fade-in-0 zoom-in-95 duration-100"
        style={{ left, top }}
      >
        {view === 'root' && (
          <>
            <p className="px-2.5 pb-1 pt-1.5 font-mono text-[10px] text-[var(--text-muted)]">{issue.identifier}</p>
            {canChangeStatus && (
              <MenuButton onClick={() => setView('status')}>
                <CircleDot size={13} className="text-[var(--text-muted)]" />
                <span className="flex-1">Change status</span>
                <ChevronRight size={12} className="text-[var(--text-muted)]" />
              </MenuButton>
            )}
            <MenuButton onClick={() => setView('priority')}>
              <Flag size={13} className="text-[var(--text-muted)]" />
              <span className="flex-1">Set priority</span>
              <ChevronRight size={12} className="text-[var(--text-muted)]" />
            </MenuButton>
            <MenuButton onClick={() => setView('assignee')}>
              <UserCircle size={13} className="text-[var(--text-muted)]" />
              <span className="flex-1">Assign to</span>
              <ChevronRight size={12} className="text-[var(--text-muted)]" />
            </MenuButton>
            <div className="my-1 h-px bg-[var(--border)]" />
            <MenuButton onClick={() => copy(issue.identifier, 'ID copied')}>
              <Copy size={13} className="text-[var(--text-muted)]" />
              Copy ID
            </MenuButton>
            <MenuButton onClick={() => copy(taskUrl, 'Link copied')}>
              <Link2 size={13} className="text-[var(--text-muted)]" />
              Copy link
            </MenuButton>
            <RoleGuard roles={[MemberRole.OWNER, MemberRole.ADMIN]}>
              <div className="my-1 h-px bg-[var(--border)]" />
              <MenuButton destructive onClick={() => { deleteIssue(issue.identifier); onClose() }}>
                <Trash2 size={13} />
                Delete
              </MenuButton>
            </RoleGuard>
          </>
        )}

        {view !== 'root' && (
          <button
            onClick={() => setView('root')}
            className="mb-1 flex w-full items-center gap-1.5 rounded px-2.5 py-1.5 text-left text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <ChevronLeft size={12} />
            Back
          </button>
        )}

        {view === 'status' && workflowStates.map((s) => (
          <MenuButton key={s.id} onClick={() => apply({ workflow_state_id: s.id })}>
            <span className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.name}
          </MenuButton>
        ))}

        {view === 'priority' && PRIORITY_OPTIONS.map((p) => (
          <MenuButton key={p.value} onClick={() => apply({ priority: p.value })}>
            {p.icon}
            {p.label}
          </MenuButton>
        ))}

        {view === 'assignee' && (
          <>
            <MenuButton onClick={() => apply({ assignee_id: null })}>
              <span className="size-4 rounded-full border border-dashed border-[var(--border)]" />
              Unassigned
            </MenuButton>
            {members.map((m) => (
              <MenuButton key={m.user.id} onClick={() => apply({ assignee_id: m.user.id })}>
                <span className="flex size-4 items-center justify-center rounded-full bg-[var(--accent)] text-[9px] font-semibold text-white">
                  {(m.user.full_name || m.user.email).charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{m.user.full_name || m.user.email}</span>
              </MenuButton>
            ))}
          </>
        )}
      </div>
    </>,
    document.body,
  )
}
