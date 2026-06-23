import { useState, useEffect, useRef } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { X, ChevronDown, Loader2, Paperclip, Bold, Italic, Underline, Strikethrough } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/shared/lib/utils'
import { useCreateIssue, useLabels } from '../hooks/useIssues'
import { issueApi } from '../services/issueApi'
import { PRIORITY_ICON } from './PriorityIcon'
import { IssuePriority } from '@/shared/types/enums'
import { ApiError } from '@/shared/types/api'
import { useWorkflowStates } from '@/modules/project/hooks/useWorkflowStates'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { useEpics } from '@/modules/epic/hooks/useEpics'
import { useCycles } from '@/modules/cycle/hooks/useCycles'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import { DatePicker } from '@/shared/components/ui/DatePicker'
import type { Issue } from '@/shared/types/models'

type AssigneeSelection =
  | { kind: 'none' }
  | { kind: 'unassigned' }
  | { kind: 'member'; id: string }

function toAssigneePayload(sel: AssigneeSelection): { assignee_id?: string | null } {
  if (sel.kind === 'none') return {}
  if (sel.kind === 'unassigned') return { assignee_id: null }
  return { assignee_id: sel.id }
}

const FIBONACCI = [1, 2, 3, 5, 8, 13, 21]

const PRIORITY_OPTIONS = [IssuePriority.HIGH, IssuePriority.MEDIUM, IssuePriority.LOW]
const PRIORITY_LABELS: Record<string, string> = {
  urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low', none: 'None',
}

/* ── Initials avatar ── */
function Avatar({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/)
  const initials = parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase()
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-300 text-[11px] font-semibold text-gray-700">
      {initials}
    </span>
  )
}

/* ── DEFAULT pill ── */
function DefaultBadge() {
  return (
    <span className="rounded border border-emerald-500/50 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-emerald-600">
      Default
    </span>
  )
}

/* ── Generic Zoho-style custom dropdown ── */
interface DropdownOption {
  value: string
  label: string
  color?: string
  icon?: React.ReactNode
}

interface ZohoDropdownProps {
  value: string
  onChange: (v: string) => void
  options: DropdownOption[]
  placeholder?: string
  isDefault?: boolean
  leadingDot?: string   // hex color for colored dot
  leadingIcon?: React.ReactNode
  showSearch?: boolean
  searchPlaceholder?: string
  renderOption?: (opt: DropdownOption) => React.ReactNode
  renderTriggerLabel?: () => React.ReactNode
}

function ZohoDropdown({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  isDefault,
  leadingDot,
  leadingIcon,
  showSearch,
  searchPlaceholder = 'Search…',
  renderOption,
  renderTriggerLabel,
}: ZohoDropdownProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) setSearch('')
  }

  const selected = options.find(o => o.value === value)
  const filtered = showSearch && search
    ? options.filter(o => o.label.toLowerCase().includes(search.toLowerCase()))
    : options

  const dotColor = selected?.color ?? leadingDot

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-sm text-[var(--text-primary)] focus:outline-none"
        >
          {dotColor && (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: dotColor }}
            />
          )}
          {!dotColor && leadingIcon && (
            <span className="flex shrink-0 items-center">{leadingIcon}</span>
          )}
          <span className={cn('flex-1 text-left', !selected && 'text-[var(--text-muted)]')}>
            {renderTriggerLabel ? renderTriggerLabel() : (selected?.label ?? placeholder)}
          </span>
          {isDefault && <DefaultBadge />}
          <ChevronDown size={14} className="shrink-0 text-emerald-500" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          align="start"
          collisionPadding={8}
          className="z-[200] w-56 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl outline-none"
        >
          {showSearch && (
            <div className="border-b border-[var(--border)] p-2">
              <input
                autoFocus
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          )}
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => { onChange(opt.value); handleOpenChange(false) }}
                className={cn(
                  'flex w-full items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors hover:bg-[var(--surface-hover)]',
                  opt.value === value && 'bg-emerald-50 text-emerald-700',
                )}
              >
                {renderOption ? renderOption(opt) : (
                  <>
                    {opt.color && (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                    )}
                    {opt.icon && <span className="flex shrink-0 items-center">{opt.icon}</span>}
                    <span className="flex-1">{opt.label}</span>
                    {opt.value === value && (
                      <span className="text-emerald-500 text-xs">✓</span>
                    )}
                  </>
                )}
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="px-3 py-2 text-xs text-[var(--text-muted)]">No results</div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/* ── Assignee dropdown (with avatar initials) ── */
interface AssigneeDropdownProps {
  value: AssigneeSelection
  onChange: (v: AssigneeSelection) => void
  members: Array<{ user: { id: string; full_name: string; email: string; avatar_url?: string | null } }>
  currentUserId?: string
}

function AssigneeDropdown({ value, onChange, members, currentUserId }: AssigneeDropdownProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) setSearch('')
  }

  const selectedMember = value.kind === 'member' ? members.find(m => m.user.id === value.id) : null
  const displayName = value.kind === 'member' && selectedMember
    ? (selectedMember.user.id === currentUserId ? 'Me' : (selectedMember.user.full_name || selectedMember.user.email))
    : value.kind === 'unassigned' ? 'Unassigned' : null

  const filtered = search
    ? members.filter(m =>
        (m.user.id === currentUserId ? 'me' : (m.user.full_name || m.user.email))
          .toLowerCase().includes(search.toLowerCase())
      )
    : members

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-sm text-[var(--text-primary)] focus:outline-none"
        >
          {value.kind === 'member' && selectedMember && (
            <Avatar name={selectedMember.user.full_name || selectedMember.user.email} />
          )}
          {value.kind === 'unassigned' && (
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--border)] text-[10px] text-[var(--text-muted)]">
              —
            </span>
          )}
          <span className={cn('flex-1 text-left', !displayName && 'text-[var(--text-muted)]')}>
            {displayName ?? 'Select user'}
          </span>
          <ChevronDown size={14} className="shrink-0 text-emerald-500" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          align="start"
          collisionPadding={8}
          className="z-[200] w-60 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl outline-none"
        >
          <div className="border-b border-[var(--border)] p-2">
            <input
              autoFocus
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Enter user name"
              className="w-full rounded bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            <button
              type="button"
              onClick={() => { onChange({ kind: 'unassigned' }); handleOpenChange(false) }}
              className={cn(
                'flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-hover)]',
                value.kind === 'unassigned' && 'bg-emerald-50 text-emerald-700',
              )}
            >
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-200 text-[10px] text-gray-500">
                —
              </span>
              <span>Unassigned</span>
              {value.kind === 'unassigned' && <span className="text-emerald-500 text-xs">✓</span>}
            </button>
            {filtered.map(m => {
              const name = m.user.full_name || m.user.email
              const label = m.user.id === currentUserId ? 'Me' : name
              const isSelected = value.kind === 'member' && value.id === m.user.id
              return (
                <button
                  key={m.user.id}
                  type="button"
                  onClick={() => { onChange({ kind: 'member', id: m.user.id }); handleOpenChange(false) }}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-hover)]',
                    isSelected && 'bg-emerald-50 text-emerald-700',
                  )}
                >
                  <Avatar name={name} />
                  <span className="flex-1 text-left">{label}</span>
                  {isSelected && <span className="text-emerald-500 text-xs">✓</span>}
                </button>
              )
            })}
            {filtered.length === 0 && (
              <div className="px-3 py-2 text-xs text-[var(--text-muted)]">No results</div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/* ── Estimation dropdown — Radix portal, escapes overflow-y-auto clipping ── */
function EstimateDropdown({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [open, setOpen] = useState(false)

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-sm text-[var(--text-primary)] focus:outline-none"
        >
          <span className={cn('flex-1 text-left', value === null && 'text-[var(--text-muted)]')}>
            {value === null ? 'Unestimated' : `${value} pts`}
          </span>
          <ChevronDown size={14} className="shrink-0 text-emerald-500" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          align="start"
          collisionPadding={8}
          className="z-[200] w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl py-1 outline-none"
        >
          <button
            type="button"
            onClick={() => { onChange(null); setOpen(false) }}
            className={cn(
              'flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-hover)]',
              value === null && 'bg-emerald-50 text-emerald-700',
            )}
          >
            <span className="flex-1 text-left">Unestimated</span>
            {value === null && <span className="text-emerald-500 text-xs">✓</span>}
          </button>
          {FIBONACCI.map(pt => (
            <button
              key={pt}
              type="button"
              onClick={() => { onChange(pt); setOpen(false) }}
              className={cn(
                'flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-hover)]',
                value === pt && 'bg-emerald-50 text-emerald-700',
              )}
            >
              <span className="flex-1 text-left">{pt}</span>
              {value === pt && <span className="text-emerald-500 text-xs">✓</span>}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/* ── Tags (Labels) dropdown — Radix portal, escapes overflow-y-auto clipping ── */
interface TagsDropdownProps {
  selectedIds: string[]
  labels: Array<{ id: string; name: string; color: string }>
  onToggle: (id: string) => void
}

function TagsDropdown({ selectedIds, labels, onToggle }: TagsDropdownProps) {
  const [open, setOpen] = useState(false)

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-sm focus:outline-none"
        >
          <div className="flex flex-1 flex-wrap gap-1 text-left">
            {selectedIds.length === 0 ? (
              <span className="text-[var(--text-muted)]">Select tags</span>
            ) : (
              selectedIds.map(id => {
                const label = labels.find(l => l.id === id)
                if (!label) return null
                return (
                  <span
                    key={id}
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                    style={{ backgroundColor: label.color }}
                  >
                    {label.name}
                  </span>
                )
              })
            )}
          </div>
          <ChevronDown size={14} className="shrink-0 text-emerald-500" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          align="start"
          collisionPadding={8}
          className="z-[200] w-52 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl py-1 outline-none"
        >
          {labels.map(l => (
            <button
              key={l.id}
              type="button"
              onClick={() => onToggle(l.id)}
              className={cn(
                'flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-hover)]',
                selectedIds.includes(l.id) && 'bg-emerald-50',
              )}
            >
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: l.color }}
              />
              <span className="flex-1 text-left">{l.name}</span>
              {selectedIds.includes(l.id) && <span className="text-emerald-500 text-xs">✓</span>}
            </button>
          ))}
          {labels.length === 0 && (
            <div className="px-3 py-2 text-xs text-[var(--text-muted)]">No labels</div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/* ── Form row ── */
function FormRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center border-b border-[var(--border)]">
      <div className="w-[180px] shrink-0 px-6 py-3">
        <span className="inline-block border-b-2 border-red-400 pb-0.5 text-sm font-normal text-[var(--text-primary)] leading-tight">
          {label}
        </span>
      </div>
      <div className="flex-1 min-w-0 px-4 py-3">{children}</div>
    </div>
  )
}

/* ── Props ── */
interface Props {
  projectKey?: string
  parentId?: string
  parentIdentifier?: string
  defaultEpicId?: string
  onClose: () => void
  onCreated?: (issue: Issue) => void
}

export function CreateIssueModal({
  projectKey,
  parentId,
  parentIdentifier,
  defaultEpicId,
  onClose,
  onCreated,
}: Props) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [workflowStateId, setWorkflowStateId] = useState('')
  const [priority, setPriority] = useState<IssuePriority>(IssuePriority.MEDIUM)
  const [epicId, setEpicId] = useState(defaultEpicId ?? '')
  const [assignee, setAssignee] = useState<AssigneeSelection>({ kind: 'none' })
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([])
  const [startDate, setStartDate] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [estimate, setEstimate] = useState<number | null>(null)
  const [cycleId, setCycleId] = useState('')
  const [stagedFiles, setStagedFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [descFocused, setDescFocused] = useState(false)
  const [error, setError] = useState('')
  const [pickedKey, setPickedKey] = useState('')
  const [visible, setVisible] = useState(false)

  const titleRef = useRef<HTMLInputElement>(null)
  const descRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: projects = [] } = useProjects()
  const effectiveProjectKey = projectKey ?? (pickedKey || (projects[0]?.key ?? ''))

  const createIssue = useCreateIssue(effectiveProjectKey)
  const { data: workflowStates = [] } = useWorkflowStates(effectiveProjectKey)
  const { data: epics = [] } = useEpics(effectiveProjectKey)
  const { data: labels = [] } = useLabels()
  const { data: members = [] } = useMembers()
  const { data: cycles = [] } = useCycles(effectiveProjectKey)
  const currentUser = useAuthStore((s) => s.user)
  const sortedMembers = currentUser
    ? [...members].sort((a, b) =>
        a.user.id === currentUser.id ? -1 : b.user.id === currentUser.id ? 1 : 0
      )
    : members

  // Animate panel in
  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(t)
  }, [])

  function handlePickTeam(key: string) {
    setPickedKey(key)
    setWorkflowStateId('')
    setEpicId('')
  }

  const nonBacklogStates = workflowStates.filter(s => s.type !== 'backlog')
  const defaultStateId =
    nonBacklogStates.find(s => s.type === 'unstarted')?.id ?? nonBacklogStates[0]?.id ?? ''
  const effectiveStateId = workflowStateId || defaultStateId

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Radix already called e.preventDefault() when closing a popover —
        // skip so we don't also dismiss the entire modal on that same keystroke.
        if (e.defaultPrevented) return
        handleClose()
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        void handleSubmit()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  })

  function handleClose() {
    setVisible(false)
    setTimeout(onClose, 280)
  }

  function toggleLabel(id: string) {
    setSelectedLabelIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    )
  }

  function wrapSelection(open: string, close: string) {
    const ta = descRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e, value } = ta
    const newValue = value.slice(0, s) + open + value.slice(s, e) + close + value.slice(e)
    setDescription(newValue)
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(s + open.length, e + open.length)
    })
  }

  function handleDescPaste(ev: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(ev.clipboardData.items)
    const imageItems = items.filter(item => item.type.startsWith('image/'))
    if (imageItems.length === 0) return
    ev.preventDefault()
    const files = imageItems.map(item => item.getAsFile()).filter(Boolean) as File[]
    const list = new DataTransfer()
    files.forEach(f => list.items.add(f))
    addStagedFiles(list.files)
  }

  function addStagedFiles(files: FileList | null) {
    if (!files) return
    const incoming = Array.from(files)
    setStagedFiles((prev) => {
      const combined = [...prev, ...incoming]
      if (combined.length > 10) {
        toast.error('Maximum 10 attachments per task')
        return prev.slice(0, 10)
      }
      return combined
    })
  }

  async function handleSubmit(e?: React.FormEvent, keepOpen = false) {
    e?.preventDefault()
    setError('')
    if (!title || !effectiveStateId || !effectiveProjectKey || createIssue.isPending) return
    try {
      const issue = await createIssue.mutateAsync({
        title,
        description,
        workflow_state_id: effectiveStateId,
        priority,
        parent_id: parentId ?? null,
        epic_id: epicId || null,
        cycle_id: cycleId || null,
        ...toAssigneePayload(assignee),
        label_ids: selectedLabelIds.length > 0 ? selectedLabelIds : undefined,
        start_date: startDate || undefined,
        due_date: dueDate || undefined,
        estimate: estimate ?? undefined,
      })
      // Upload staged files sequentially
      let uploadErrors = 0
      for (const file of stagedFiles) {
        try {
          await issueApi.uploadAttachment(effectiveProjectKey, issue.identifier, file)
        } catch {
          uploadErrors++
        }
      }
      if (uploadErrors > 0) {
        toast.error(`${uploadErrors} file(s) failed to upload`)
      }
      onCreated?.(issue)
      if (keepOpen) {
        toast.success(`${issue.identifier} created`)
        setTitle('')
        setDescription('')
        setAssignee({ kind: 'none' })
        setStagedFiles([])
        titleRef.current?.focus()
      } else {
        handleClose()
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create task')
    }
  }

  const selectedState = workflowStates.find(s => s.id === effectiveStateId)
  const isDefaultState = !workflowStateId || effectiveStateId === defaultStateId
  const isDefaultPriority = priority === IssuePriority.MEDIUM

  // Build dropdown options
  const stateOptions: DropdownOption[] = nonBacklogStates.map(s => ({
    value: s.id,
    label: s.name,
    color: s.color,
  }))

  const epicOptions: DropdownOption[] = [
    { value: '', label: 'Select epic' },
    ...epics.map(e => ({ value: e.id, label: e.name, color: e.color })),
  ]

  const priorityOptions: DropdownOption[] = PRIORITY_OPTIONS.map(p => ({
    value: p,
    label: PRIORITY_LABELS[p] ?? p,
    icon: PRIORITY_ICON[p],
  }))

  const sprintOptions: DropdownOption[] = [
    { value: '', label: 'Backlog' },
    ...cycles
      .filter(c => c.status === 'active')
      .map(c => ({ value: c.id, label: `Active Sprint — ${c.name}` })),
    ...cycles
      .filter(c => c.status !== 'active')
      .map(c => ({ value: c.id, label: c.name })),
  ]

  return (
    <>
      {/* Overlay */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/40 transition-opacity duration-300',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        onClick={handleClose}
      />

      {/* Slide panel */}
      <div
        className={cn(
          'fixed right-0 top-0 z-50 flex h-full w-full max-w-[680px] flex-col bg-[var(--surface)] shadow-2xl transition-transform duration-300',
          visible ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-6 py-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {parentIdentifier ? `Subtask · ${parentIdentifier}` : 'Create Item'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="rounded border border-red-400 p-1 text-red-400 transition-colors hover:bg-red-50"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={e => handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          {/* Top fields (outside scrollable rows) */}
          <div className="shrink-0 border-b border-[var(--border)] px-6 pt-4 pb-2">
            {/* Item Name */}
            <label className="mb-1 block text-xs font-semibold text-[var(--text-primary)] border-b-2 border-emerald-500 inline-block pb-0.5">
              Item Name
            </label>
            <input
              ref={titleRef}
              autoFocus
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Item name"
              required
              className="mt-1 w-full bg-transparent text-[15px] font-medium text-[var(--text-primary)] placeholder:font-normal placeholder:text-[var(--text-placeholder)] border-b border-[var(--border)] focus:border-[var(--accent)] focus:outline-none py-2 transition-colors"
            />

            {/* Description */}
            <div className="mt-3">
              <p className="mb-1 text-xs font-semibold text-[var(--text-primary)] border-b-2 border-red-400 inline-block pb-0.5">
                Description
              </p>
              {/* Toolbar — visible when description focused */}
              {descFocused && (
                <div className="flex items-center gap-0.5 rounded-t border border-b-0 border-[var(--border)] bg-[var(--surface-hover)] px-1.5 py-1">
                  {[
                    { icon: <Bold size={12} />, open: '**', close: '**', title: 'Bold' },
                    { icon: <Italic size={12} />, open: '*', close: '*', title: 'Italic' },
                    { icon: <Underline size={12} />, open: '<u>', close: '</u>', title: 'Underline' },
                    { icon: <Strikethrough size={12} />, open: '~~', close: '~~', title: 'Strikethrough' },
                  ].map(({ icon, open, close, title }) => (
                    <button
                      key={title}
                      type="button"
                      title={title}
                      onMouseDown={(e) => { e.preventDefault(); wrapSelection(open, close) }}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--border)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      {icon}
                    </button>
                  ))}
                  <div className="mx-1 h-3.5 w-px bg-[var(--border)]" />
                  <button
                    type="button"
                    title="Attach file"
                    onMouseDown={(e) => { e.preventDefault(); fileInputRef.current?.click() }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--border)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    <Paperclip size={12} />
                  </button>
                </div>
              )}
              <textarea
                ref={descRef}
                value={description}
                onChange={e => setDescription(e.target.value)}
                onFocus={() => {
                  if (blurTimerRef.current) clearTimeout(blurTimerRef.current)
                  setDescFocused(true)
                }}
                onBlur={() => {
                  blurTimerRef.current = setTimeout(() => setDescFocused(false), 150)
                }}
                onPaste={handleDescPaste}
                placeholder="Description"
                rows={3}
                className={cn(
                  'w-full bg-transparent text-sm text-[var(--text-muted)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none py-2 px-2 border border-[var(--border)] transition-colors',
                  descFocused ? 'rounded-b rounded-tl-none border-t-0 border-[var(--accent)]/40' : 'rounded',
                )}
              />
              {/* Drop zone — inside description section */}
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragging(false)
                  addStagedFiles(e.dataTransfer.files)
                }}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'mt-2 flex cursor-pointer items-center justify-between rounded border px-4 py-3 transition-colors',
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent)]/5'
                    : 'border-[var(--border)] hover:border-[var(--accent)]/50 bg-[var(--surface-hover)]/40',
                )}
              >
                <span className="text-xs text-[var(--text-muted)]">
                  Drop or{' '}
                  <span className="font-medium text-emerald-500">Select files</span>
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => addStagedFiles(e.target.files)}
              />
              {stagedFiles.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {stagedFiles.map((f, i) => (
                    f.type.startsWith('image/') ? (
                      <div key={i} className="relative h-16 w-16 shrink-0">
                        <img
                          src={URL.createObjectURL(f)}
                          alt={f.name}
                          className="h-full w-full rounded object-cover border border-[var(--border)]"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setStagedFiles((prev) => prev.filter((_, idx) => idx !== i))
                          }}
                          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white hover:bg-red-600"
                        >
                          <X size={8} />
                        </button>
                      </div>
                    ) : (
                      <span
                        key={i}
                        className="flex items-center gap-1 rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]"
                      >
                        {f.name}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setStagedFiles((prev) => prev.filter((_, idx) => idx !== i))
                          }}
                          className="ml-0.5 text-[var(--text-muted)] hover:text-red-400"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    )
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Scrollable rows */}
          <div className="flex-1 overflow-y-auto">

            {/* Team — only when not in a team context */}
            {!projectKey && (
              <FormRow label="Team">
                <ZohoDropdown
                  value={effectiveProjectKey}
                  onChange={handlePickTeam}
                  options={projects.map(p => ({ value: p.key, label: p.name }))}
                  placeholder="Select team"
                />
              </FormRow>
            )}

            {/* Assign Users */}
            <FormRow label="Assign Users">
              <AssigneeDropdown
                value={assignee}
                onChange={setAssignee}
                members={sortedMembers}
                currentUserId={currentUser?.id}
              />
            </FormRow>

            {/* Status */}
            <FormRow label="Status">
              <ZohoDropdown
                value={effectiveStateId}
                onChange={setWorkflowStateId}
                options={stateOptions}
                isDefault={isDefaultState}
                leadingDot={selectedState?.color}
              />
            </FormRow>

            {/* Add to (sprint) */}
            {!parentId && (
              <FormRow label="Add to">
                <ZohoDropdown
                  value={cycleId}
                  onChange={setCycleId}
                  options={sprintOptions}
                  placeholder="Backlog"
                />
              </FormRow>
            )}

            {/* Epic */}
            {!parentId && (
              <FormRow label="Epic">
                <ZohoDropdown
                  value={epicId}
                  onChange={setEpicId}
                  options={epicOptions}
                  placeholder="Select epic"
                />
              </FormRow>
            )}

            {/* Priority */}
            <FormRow label="Priority">
              <ZohoDropdown
                value={priority}
                onChange={v => setPriority(v as IssuePriority)}
                options={priorityOptions}
                isDefault={isDefaultPriority}
                leadingIcon={PRIORITY_ICON[priority]}
              />
            </FormRow>

            {/* Start Date */}
            <FormRow label="Start Date">
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                placeholder="dd/MMM/yyyy"
                borderless
              />
            </FormRow>

            {/* End Date */}
            <FormRow label="End Date">
              <DatePicker
                value={dueDate}
                onChange={setDueDate}
                placeholder="dd/MMM/yyyy"
                borderless
              />
            </FormRow>

            {/* Tags */}
            <FormRow label="Tags">
              <TagsDropdown
                selectedIds={selectedLabelIds}
                labels={labels}
                onToggle={toggleLabel}
              />
            </FormRow>

            {/* Estimation Points */}
            <FormRow label="Estimation Points">
              <EstimateDropdown value={estimate} onChange={setEstimate} />
            </FormRow>

          </div>

          {error && <p className="shrink-0 px-6 py-2 text-sm text-red-500">{error}</p>}

          {/* Footer */}
          <div className="flex shrink-0 items-center gap-3 border-t border-[var(--border)] px-6 py-4">
            <button
              type="submit"
              disabled={!title || !effectiveStateId || !effectiveProjectKey || createIssue.isPending}
              className="flex items-center gap-1.5 rounded-md bg-green-500 px-5 py-2 text-sm font-medium text-white disabled:opacity-50 transition-opacity hover:bg-green-600"
            >
              {createIssue.isPending && <Loader2 size={13} className="animate-spin" />}
              Create
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(undefined, true)}
              disabled={!title || !effectiveStateId || !effectiveProjectKey || createIssue.isPending}
              className="rounded-md border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              Add More
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-md px-4 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </>
  )
}
