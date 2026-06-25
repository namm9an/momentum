import { useState } from 'react'
import {
  X,
  SlidersHorizontal,
  Share2,
  Loader2,
  Anchor,
  Rocket,
  Clock,
  Users,
  Bookmark,
  Lock,
  Globe,
} from 'lucide-react'
import { Tooltip } from '@/shared/components/ui/Tooltip'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useLabels } from '@/modules/issue/hooks/useIssues'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { MemberRole } from '@/shared/types/enums'
import type { ViewFilters, CreateViewData, FilterSpec } from '../services/viewsApi'
import { MultiSelect, CompoundFilter, STATUS_OPTIONS, PRIORITY_OPTIONS } from './ViewFilterControls'

const ICON_OPTIONS = [
  { value: 'bookmark', label: 'General view', icon: Bookmark },
  { value: 'anchor', label: 'Stable / Fixed scope', icon: Anchor },
  { value: 'rocket', label: 'Sprint / Fast-moving', icon: Rocket },
  { value: 'clock', label: 'Time-sensitive / Deadlines', icon: Clock },
  { value: 'users', label: 'Team / People-focused', icon: Users },
]

type Visibility = 'private' | 'team' | 'workspace'

interface Props {
  open: boolean
  onClose: () => void
  onSubmit: (data: CreateViewData) => Promise<void>
  isPending: boolean
  initialData?: {
    name: string
    description?: string
    filters: ViewFilters
    is_shared: boolean
    icon?: string
    project_id?: string | null
  }
}


export function CreateViewModal({ open, onClose, onSubmit, isPending, initialData }: Props) {
  const [name, setName] = useState(initialData?.name ?? '')
  const [description, setDescription] = useState(initialData?.description ?? '')
  const [icon, setIcon] = useState(initialData?.icon ?? 'bookmark')
  const [visibility, setVisibility] = useState<Visibility>(
    initialData?.project_id ? 'team' : initialData?.is_shared ? 'workspace' : 'private',
  )
  const [statusFilter, setStatusFilter] = useState<string[]>(
    Array.isArray(initialData?.filters?.status) ? (initialData!.filters.status as string[]) : [],
  )
  const [priorityFilter, setPriorityFilter] = useState<string[]>(
    Array.isArray(initialData?.filters?.priority) ? (initialData!.filters.priority as string[]) : [],
  )
  const [assigneeFilter, setAssigneeFilter] = useState<FilterSpec | undefined>(
    initialData?.filters?.assignee,
  )
  const [labelFilter, setLabelFilter] = useState<FilterSpec | undefined>(
    initialData?.filters?.label,
  )
  const [hasCycle, setHasCycle] = useState<boolean | undefined>(initialData?.filters?.has_cycle)
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialData?.project_id ?? '')
  const [error, setError] = useState('')

  const { data: members = [] } = useMembers()
  const { data: labels = [] } = useLabels()
  const { data: projects = [] } = useProjects()

  const myRole = useMyRole()
  const canShareWorkspace = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN

  const memberOptions = members.map((m: { user: { id: string; full_name: string; email: string } }) => ({
    value: m.user.id,
    label: m.user.full_name || m.user.email,
  }))

  const labelOptions = labels.map((l) => ({
    value: l.id,
    label: l.name,
    color: l.color,
  }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!name.trim()) {
      setError('View name is required')
      return
    }
    const filters: ViewFilters = {}
    if (statusFilter.length > 0) filters.status = statusFilter
    if (priorityFilter.length > 0) filters.priority = priorityFilter
    if (assigneeFilter !== undefined) filters.assignee = assigneeFilter
    if (labelFilter !== undefined) filters.label = labelFilter
    if (hasCycle !== undefined) filters.has_cycle = hasCycle

    if (visibility === 'team' && !selectedProjectId) {
      setError('Please select a project for team visibility.')
      return
    }

    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        filters,
        is_shared: visibility !== 'private',
        project_id: visibility === 'team' ? selectedProjectId : null,
        icon,
      })
    } catch {
      setError('Failed to save view. Please try again.')
    }
  }

  const hasAnyFilter =
    statusFilter.length > 0 ||
    priorityFilter.length > 0 ||
    assigneeFilter !== undefined ||
    labelFilter !== undefined ||
    hasCycle !== undefined


  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {initialData ? 'Edit view' : 'Create new view'}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">View name</label>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My high priority bugs"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 transition-all"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">Description (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Tasks created by Stefan in the last week"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 transition-all"
            />
          </div>

          {/* Icon Picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">Icon</label>
            <div className="flex gap-2">
              {ICON_OPTIONS.map((opt) => {
                const IconComponent = opt.icon
                const isSelected = icon === opt.value
                return (
                  <Tooltip key={opt.value} content={opt.label} delay={200}>
                    <button
                      type="button"
                      onClick={() => setIcon(opt.value)}
                      className={`flex items-center justify-center p-2 rounded-lg border text-xs transition-all ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      <IconComponent size={16} />
                    </button>
                  </Tooltip>
                )
              })}
            </div>
          </div>

          {/* Filters */}
          <div className="space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">
              <SlidersHorizontal size={11} /> Filters
            </p>
            <div className="flex flex-wrap gap-2">
              <MultiSelect
                label="Status"
                options={STATUS_OPTIONS}
                selected={statusFilter}
                onChange={setStatusFilter}
              />
              <MultiSelect
                label="Priority"
                options={PRIORITY_OPTIONS}
                selected={priorityFilter}
                onChange={setPriorityFilter}
              />
              <CompoundFilter
                label="Assignee"
                options={memberOptions}
                value={assigneeFilter}
                onChange={setAssigneeFilter}
              />
              <CompoundFilter
                label="Label"
                options={labelOptions}
                value={labelFilter}
                onChange={setLabelFilter}
              />
            </div>

            {/* Sprint scope */}
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Sprint scope</p>
              <div className="flex overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)]">
                {([
                  { label: 'Any', value: undefined },
                  { label: 'In sprint', value: true },
                  { label: 'Not in sprint', value: false },
                ] as { label: string; value: boolean | undefined }[]).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setHasCycle(opt.value)}
                    className={`flex-1 py-1.5 text-[11px] font-medium transition-colors ${
                      hasCycle === opt.value
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {!hasAnyFilter && (
              <p className="text-[11px] text-[var(--text-muted)]/60 italic">
                No filters selected — this view will show all issues.
              </p>
            )}
          </div>

          {/* Visibility */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">Visibility</label>
            <div className="flex gap-1.5">
              {([
                { value: 'private' as Visibility, label: 'Private', desc: 'Only you', Icon: Lock },
                { value: 'team' as Visibility, label: 'Team', desc: 'Pick a project', Icon: Users },
                { value: 'workspace' as Visibility, label: 'Workspace', desc: 'Admin / Owner only', Icon: Globe },
              ]).map((opt) => {
                const isDisabled = opt.value === 'workspace' && !canShareWorkspace
                return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => !isDisabled && setVisibility(opt.value)}
                  title={isDisabled ? 'Only admins and owners can create workspace-wide views' : undefined}
                  className={`flex flex-col items-center gap-0.5 px-3 py-2 rounded-lg border text-xs transition-all flex-1 ${
                    isDisabled
                      ? 'opacity-50 cursor-not-allowed border-[var(--border)] text-[var(--text-muted)]'
                      : visibility === opt.value
                        ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)]/50'
                  }`}
                >
                  <opt.Icon size={12} />
                  <span className="font-medium">{opt.label}</span>
                  <span className="text-[9px] opacity-70">{opt.desc}</span>
                </button>
              )})}
            </div>
            {visibility === 'team' && (
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">Select a project…</option>
                {projects.map((p: { id: string; key: string; name: string }) => (
                  <option key={p.id} value={p.id}>{p.key} — {p.name}</option>
                ))}
              </select>
            )}
            {visibility === 'workspace' && (
              <p className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]/70">
                <Share2 size={10} /> All workspace members can see this view.
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {isPending && <Loader2 size={12} className="animate-spin" />}
              {initialData ? 'Save changes' : 'Create view'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
