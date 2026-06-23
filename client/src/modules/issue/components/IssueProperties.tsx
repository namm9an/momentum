import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Check, User, Timer, X, Target } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/shared/lib/utils'
import { IssuePriority, MemberRole } from '@/shared/types/enums'
import { PRIORITY_LABELS } from '@/shared/lib/constants'

const FIBONACCI = [1, 2, 3, 5, 8, 13, 21]
const SELECTABLE_PRIORITIES = [IssuePriority.HIGH, IssuePriority.MEDIUM, IssuePriority.LOW]
// Zoho-style "Story" tag for long-running work; plus a default for ad-hoc tags.
const STORY_LABEL_COLOR = '#8b5cf6'
const DEFAULT_LABEL_COLOR = '#6366f1'
import { useUpdateIssue } from '../hooks/useIssueMutations'
import { useLabels, useCreateLabel } from '../hooks/useIssues'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { Avatar } from '@/shared/components/ui/Avatar'
import { PriorityBadge, PRIORITY_ICON } from './PriorityIcon'
import { useWorkflowStates } from '@/modules/project/hooks/useWorkflowStates'
import { useCycles } from '@/modules/cycle/hooks/useCycles'
import { useSetIssueCycle } from '@/modules/cycle/hooks/useCycleMutations'
import { useEpics } from '@/modules/epic/hooks/useEpics'
import { DatePicker } from '@/shared/components/ui/DatePicker'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import type { Issue, Membership } from '@/shared/types/models'

// ── Popover via portal ────────────────────────────────────────────────────────

function Popover({
  anchor,
  onClose,
  children,
}: {
  anchor: DOMRect
  onClose: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [onClose])

  const spaceBelow = window.innerHeight - anchor.bottom
  const top = spaceBelow > 220 ? anchor.bottom + 4 : anchor.top - 4

  return createPortal(
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top,
        left: anchor.left,
        transform: spaceBelow <= 220 ? 'translateY(-100%)' : undefined,
        zIndex: 9999,
        minWidth: Math.max(anchor.width, 160),
      }}
      className="rounded-lg border border-[var(--border)] bg-[var(--background)] py-1 shadow-xl"
    >
      {children}
    </div>,
    document.body,
  )
}

// ── Sidebar row ───────────────────────────────────────────────────────────────

function PropRow({
  label,
  display,
  children,
  dataProperty,
}: {
  label: string
  display: React.ReactNode
  children: (close: () => void) => React.ReactNode
  dataProperty?: string
}) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  function toggle() {
    if (anchor) { setAnchor(null); return }
    const rect = btnRef.current?.getBoundingClientRect()
    if (rect) setAnchor(rect)
  }

  const close = useCallback(() => setAnchor(null), [])

  return (
    <div className="flex min-h-[30px] items-center py-0.5">
      <span className="w-[84px] shrink-0 text-xs text-[var(--text-muted)]">{label}</span>
      <button
        ref={btnRef}
        onClick={toggle}
        data-property={dataProperty}
        className="flex flex-1 items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] justify-start text-left outline-none"
      >
        {display}
      </button>
      {anchor && <Popover anchor={anchor} onClose={close}>{children(close)}</Popover>}
    </div>
  )
}

function DropdownItem({
  selected,
  onClick,
  children,
}: {
  selected?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 px-3 py-1.5 text-xs transition-colors hover:bg-[var(--surface-hover)]',
        selected && 'bg-[var(--surface-hover)]',
      )}
    >
      <span className="flex w-3 shrink-0 items-center justify-center">
        {selected && <Check size={11} className="text-[var(--accent)]" />}
      </span>
      {children}
    </button>
  )
}

function AssigneeDropdownContent({
  members,
  issue,
  set,
  close,
}: {
  members: Membership[]
  issue: Issue
  set: (data: object, successMessage?: string) => void
  close: () => void
}) {
  const [search, setSearch] = useState('')
  const q = search.toLowerCase()
  const filtered = members.filter((m) =>
    (m.user.full_name || m.user.email).toLowerCase().includes(q),
  )
  return (
    <>
      <div className="border-b border-[var(--border)] px-2 py-1">
        <input
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search members…"
          className="w-full rounded bg-transparent px-2 py-1 text-xs outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>
      <DropdownItem selected={!issue.assignee} onClick={() => { set({ assignee_id: null }, 'Assignee updated'); close() }}>
        <User size={12} className="text-[var(--text-muted)]" />
        <span>Unassigned</span>
      </DropdownItem>
      {filtered.map((m) => (
        <DropdownItem key={m.user.id} selected={issue.assignee?.id === m.user.id} onClick={() => { set({ assignee_id: m.user.id }, 'Assignee updated'); close() }}>
          <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="sm" />
          <span className="truncate">{m.user.full_name || m.user.email}</span>
        </DropdownItem>
      ))}
      {filtered.length === 0 && (
        <div className="px-3 py-2 text-[11px] text-[var(--text-muted)]">No members found</div>
      )}
    </>
  )
}

interface Props {
  issue: Issue
  projectKey: string
}

export function IssueProperties({ issue, projectKey }: Props) {
  const update = useUpdateIssue(projectKey, issue.identifier)
  const { data: workflowStates = [] } = useWorkflowStates(projectKey)
  const { data: members = [] } = useMembers()
  const { data: labels = [] } = useLabels()
  const createLabel = useCreateLabel()
  const [newLabel, setNewLabel] = useState('')
  const { data: cycles = [] } = useCycles(projectKey)
  const setCycle = useSetIssueCycle(projectKey)
  const { data: epics = [] } = useEpics(projectKey)
  const myRole = useMyRole()
  const currentUserId = useAuthStore((s) => s.user?.id)
  const canManageSprint = myRole !== MemberRole.MEMBER
  // Members may only change status of issues assigned to them (matches backend guard)
  const canChangeStatus = myRole !== MemberRole.MEMBER || issue.assignee?.id === currentUserId

  function set(data: Parameters<typeof update.mutate>[0], successMessage?: string) {
    update.mutate(data, {
      onSuccess: successMessage ? () => toast.success(successMessage) : undefined,
    })
  }

  const currentState = workflowStates.find(s => s.id === issue.workflow_state_id)

  const statusDisplay = (
    <span className="flex items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: currentState?.color ?? '#6b7280' }} />
      <span className="font-medium">{currentState?.name ?? issue.status}</span>
    </span>
  )

  const statusChildren = (close: () => void) => (
    <>
      {workflowStates.map((s) => (
        <DropdownItem key={s.id} selected={s.id === issue.workflow_state_id} onClick={() => { set({ workflow_state_id: s.id }, 'Status updated'); close() }}>
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
          <span>{s.name}</span>
        </DropdownItem>
      ))}
    </>
  )

  const priorityDisplay = <PriorityBadge priority={issue.priority as IssuePriority} />

  const priorityChildren = (close: () => void) => (
    <>
      {SELECTABLE_PRIORITIES.map((p) => (
        <DropdownItem key={p} selected={p === issue.priority} onClick={() => { set({ priority: p }, 'Priority updated'); close() }}>
          {PRIORITY_ICON[p]}
          <span>{PRIORITY_LABELS[p]}</span>
        </DropdownItem>
      ))}
    </>
  )

  const assigneeDisplay = issue.assignee ? (
    <span className="flex items-center gap-1.5">
      <Avatar src={issue.assignee.avatar_url} name={issue.assignee.full_name || issue.assignee.email} size="sm" />
      <span className="truncate font-medium">{issue.assignee.full_name || issue.assignee.email}</span>
    </span>
  ) : (
    <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
      <User size={13} />
      <span>Unassigned</span>
    </span>
  )

  const assigneeChildren = (close: () => void) => (
    <AssigneeDropdownContent members={members} issue={issue} set={set} close={close} />
  )

  const labelsDisplay = issue.labels?.length > 0 ? (
    <div className="flex flex-wrap gap-1">
      {issue.labels.map((l) => (
        <span key={l.id} className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white" style={{ backgroundColor: l.color }}>
          {l.name}
        </span>
      ))}
    </div>
  ) : (
    <span className="text-[var(--text-muted)] font-normal">None</span>
  )

  const labelsChildren = (close: () => void) => {
    const currentIds = new Set(issue.labels?.map((l) => l.id))
    function toggleLabel(labelId: string) {
      const next = currentIds.has(labelId)
        ? [...currentIds].filter((id) => id !== labelId)
        : [...currentIds, labelId]
      set({ label_ids: next })
    }
    async function createAndApply(name: string, color: string) {
      const trimmed = name.trim()
      if (!trimmed || createLabel.isPending) return
      const existing = labels.find((l) => l.name.toLowerCase() === trimmed.toLowerCase())
      if (existing) {
        if (!currentIds.has(existing.id)) toggleLabel(existing.id)
        setNewLabel('')
        return
      }
      const created = await createLabel.mutateAsync({ name: trimmed, color })
      set({ label_ids: [...currentIds, created.id] })
      setNewLabel('')
    }
    const hasStory = labels.some((l) => l.name.toLowerCase() === 'story')
    return (
      <>
        {labels.map((l) => (
          <DropdownItem key={l.id} selected={currentIds.has(l.id)} onClick={() => toggleLabel(l.id)}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: l.color }} />
            <span className="truncate">{l.name}</span>
          </DropdownItem>
        ))}
        {labels.length === 0 && (
          <div className="px-3 py-1.5 text-xs text-[var(--text-muted)]">No tags yet — create one below.</div>
        )}

        {/* Create tag — Story quick-add + free-text */}
        <div className="mt-1 border-t border-[var(--border)] pt-1">
          {!hasStory && (
            <DropdownItem onClick={() => createAndApply('Story', STORY_LABEL_COLOR)}>
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: STORY_LABEL_COLOR }} />
              <span>Add <span className="font-semibold">Story</span> tag</span>
              <span className="ml-1 text-[10px] text-[var(--text-muted)]">long task</span>
            </DropdownItem>
          )}
          <div className="px-2 py-1.5">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); void createAndApply(newLabel, DEFAULT_LABEL_COLOR) }
              }}
              placeholder="Create a tag…"
              className="w-full rounded border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {currentIds.size > 0 && (
          <div className="mt-1 border-t border-[var(--border)] pt-1">
            <DropdownItem onClick={() => { set({ label_ids: [] }); close() }}>
              <X size={12} className="text-[var(--text-muted)]" />
              <span className="text-[var(--text-muted)]">Clear labels</span>
            </DropdownItem>
          </div>
        )}
      </>
    )
  }

  const sprintDisplay = issue.cycle_id ? (
    <span className="flex items-center gap-1.5">
      <Timer size={12} className="text-green-500" />
      <span className="truncate font-medium">{cycles.find((c) => c.id === issue.cycle_id)?.name ?? 'Sprint'}</span>
    </span>
  ) : (
    <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
      <Timer size={12} />
      <span>No sprint</span>
    </span>
  )

  const sprintChildren = (close: () => void) => (
    <>
      <DropdownItem selected={!issue.cycle_id} onClick={() => { setCycle.mutate({ identifier: issue.identifier, cycleId: null }); close() }}>
        <Timer size={12} className="text-[var(--text-muted)]" />
        <span>No sprint</span>
      </DropdownItem>
      {cycles.map((c) => (
        <DropdownItem key={c.id} selected={issue.cycle_id === c.id} onClick={() => { setCycle.mutate({ identifier: issue.identifier, cycleId: c.id }); close() }}>
          <Timer size={12} className={c.status === 'active' ? 'text-green-500' : 'text-[var(--text-muted)]'} />
          <span className="truncate">{c.name}</span>
        </DropdownItem>
      ))}
    </>
  )

  const epicDisplay = issue.epic_id ? (() => {
    const ep = epics.find((e) => e.id === issue.epic_id)
    return (
      <span className="flex items-center gap-1.5">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: ep?.color ?? '#6366F1' }} />
        <span className="truncate font-medium">{ep?.name ?? 'Epic'}</span>
      </span>
    )
  })() : (
    <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
      <Target size={12} />
      <span>No epic</span>
    </span>
  )

  const epicChildren = (close: () => void) => (
    <>
      <DropdownItem selected={!issue.epic_id} onClick={() => { set({ epic_id: null }); close() }}>
        <Target size={12} className="text-[var(--text-muted)]" />
        <span>No epic</span>
      </DropdownItem>
      {epics.map((e) => (
        <DropdownItem key={e.id} selected={issue.epic_id === e.id} onClick={() => { set({ epic_id: e.id }); close() }}>
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
          <span className="truncate">{e.name}</span>
        </DropdownItem>
      ))}
    </>
  )

  const estimateDisplay = issue.estimate ? (
    <span className="font-semibold text-[var(--accent)]">{issue.estimate} points</span>
  ) : (
    <span className="text-[var(--text-muted)]">No estimate</span>
  )

  const estimateChildren = (close: () => void) => (
    <div className="p-2 flex flex-wrap gap-1 max-w-[160px]">
      {FIBONACCI.map((pt) => {
        const active = issue.estimate === pt
        return (
          <button
            key={pt}
            type="button"
            onClick={() => { set({ estimate: active ? null : pt }, 'Estimate updated'); close() }}
            className={cn(
              'h-7 w-7 rounded border text-xs font-semibold transition-colors',
              active
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
            )}
          >
            {pt}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className="flex flex-col gap-1 py-1">
      {canChangeStatus ? (
        <PropRow label="Status" dataProperty="status" display={statusDisplay}>{statusChildren}</PropRow>
      ) : (
        <div className="flex min-h-[30px] items-center py-0.5">
          <span className="w-[84px] shrink-0 text-xs text-[var(--text-muted)]">Status</span>
          <div className="flex items-center gap-1.5 px-2 text-xs text-[var(--text-primary)]">{statusDisplay}</div>
        </div>
      )}
      <PropRow label="Priority" dataProperty="priority" display={priorityDisplay}>{priorityChildren}</PropRow>
      <PropRow label="Assignee" dataProperty="assignee" display={assigneeDisplay}>{assigneeChildren}</PropRow>
      <PropRow label="Labels" dataProperty="labels" display={labelsDisplay}>{labelsChildren}</PropRow>

      {canManageSprint ? (
        <PropRow label="Sprint" display={sprintDisplay}>{sprintChildren}</PropRow>
      ) : (
        <div className="flex min-h-[30px] items-center py-0.5">
          <span className="w-[84px] shrink-0 text-xs text-[var(--text-muted)]">Sprint</span>
          <div className="flex items-center gap-1.5 px-2 text-xs text-[var(--text-primary)]">{sprintDisplay}</div>
        </div>
      )}

      <PropRow label="Epic" display={epicDisplay}>{epicChildren}</PropRow>

      <div className="flex min-h-[30px] items-center py-0.5">
        <span className="w-[84px] shrink-0 text-xs text-[var(--text-muted)]">Start date</span>
        <div className="flex-1 flex justify-start">
          <DatePicker
            value={issue.start_date ? issue.start_date.split('T')[0] : ''}
            onChange={(v) => set({ start_date: v || null })}
            placeholder="Set start date"
            borderless
            popoverAlign="left"
            className="text-xs w-full"
          />
        </div>
      </div>

      <div className="flex min-h-[30px] items-center py-0.5">
        <span className="w-[84px] shrink-0 text-xs text-[var(--text-muted)]">Due date</span>
        <div className="flex-1 flex justify-start">
          <DatePicker
            value={issue.due_date ? issue.due_date.split('T')[0] : ''}
            onChange={(v) => set({ due_date: v || null }, 'Due date updated')}
            placeholder="Set due date"
            borderless
            popoverAlign="left"
            className="text-xs w-full"
          />
        </div>
      </div>

      <PropRow label="Estimate" display={estimateDisplay}>{estimateChildren}</PropRow>

    </div>
  )
}
