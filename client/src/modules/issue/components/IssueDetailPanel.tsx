import { useState, useRef, useEffect, forwardRef } from 'react'
import { format } from 'date-fns'
import {
  X, Trash2, Plus, ArrowLeft, ChevronDown,
  Circle, CircleDot, Timer, Eye, CheckCircle2, XCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { FavoriteButton } from '@/modules/favorites'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import { useKeyboardShortcut } from '@/shared/hooks/useKeyboardShortcut'
import { useIssue } from '../hooks/useIssues'
import { useDeleteIssue, useUpdateIssue } from '../hooks/useIssueMutations'
import { IssueProperties } from './IssueProperties'
import { IssueComments } from './IssueComments'
import { IssueActivity } from './IssueActivity'
import { IssueDescription } from './IssueDescription'
import { IssueRelations } from './IssueRelations'
import { TimeLogSection } from './TimeLogSection'
import { AttachmentsSection } from './AttachmentsSection'
import { CreateIssueModal } from './CreateIssueModal'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'
import { MemberRole } from '@/shared/types/enums'
import type { Issue } from '@/shared/types/models'

// ── Section registry ──────────────────────────────────────────────────────────

const SECTIONS = [
  { id: 'details',     label: 'Details'     },
  { id: 'description', label: 'Description' },
  { id: 'attachments', label: 'Attachments' },
  { id: 'comments',    label: 'Comments'    },
  { id: 'activity',    label: 'Activity'    },
  { id: 'timelog',     label: 'Log Hours'   },
  { id: 'subitems',    label: 'Subitems'    },
  { id: 'relations',   label: 'Relations'   },
] as const

type SectionId = typeof SECTIONS[number]['id']

// ── Sub-issue helpers ─────────────────────────────────────────────────────────

const SUB_STATUS_ICON: Record<string, React.ReactNode> = {
  backlog:     <Circle size={12} className="text-[var(--text-muted)]" />,
  todo:        <CircleDot size={12} className="text-gray-400" />,
  in_progress: <Timer size={12} className="text-amber-400" />,
  in_review:   <Eye size={12} className="text-blue-400" />,
  done:        <CheckCircle2 size={12} className="text-emerald-500" />,
  cancelled:   <XCircle size={12} className="text-red-400" />,
}

const SUB_STATUS_LABEL: Record<string, string> = {
  backlog:     'Backlog',
  todo:        'To do',
  in_progress: 'In Progress',
  in_review:   'In Review',
  done:        'Done',
  cancelled:   'Cancelled',
}

function SubInitials({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/)
  const initials = parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase()
  return (
    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gray-300 text-[9px] font-semibold text-gray-700">
      {initials}
    </span>
  )
}

// ── CollapsibleSection ────────────────────────────────────────────────────────

const CollapsibleSection = forwardRef<
  HTMLDivElement,
  { id: string; label: string; collapsed: boolean; onToggle: () => void; children: React.ReactNode }
>(({ id, label, collapsed, onToggle, children }, ref) => (
  <div id={id} ref={ref}>
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center gap-2 px-6 py-3.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
    >
      <ChevronDown
        size={14}
        className={cn(
          'shrink-0 text-[var(--text-muted)] transition-transform duration-150',
          collapsed && '-rotate-90',
        )}
      />
      <span className="text-[14px] font-semibold text-[var(--text-primary)]">{label}</span>
    </button>
    {!collapsed && <div className="px-6 pb-5">{children}</div>}
  </div>
))
CollapsibleSection.displayName = 'CollapsibleSection'

// ── ScrollNavBar ──────────────────────────────────────────────────────────────

function ScrollNavBar({
  activeSectionId,
  visibleSectionIds,
  onNavClick,
}: {
  activeSectionId: SectionId
  visibleSectionIds: SectionId[]
  onNavClick: (id: SectionId) => void
}) {
  const visible = SECTIONS.filter((s) => visibleSectionIds.includes(s.id))
  return (
    <div className="flex shrink-0 overflow-x-auto border-b border-[var(--border)] px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {visible.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onNavClick(s.id)}
          className={cn(
            'shrink-0 whitespace-nowrap px-4 py-3 text-[13px] font-medium transition-colors',
            activeSectionId === s.id
              ? 'border-b-2 border-[var(--accent)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
          )}
        >
          {s.label}
        </button>
      ))}
    </div>
  )
}

// ── ModalSkeleton ─────────────────────────────────────────────────────────────

function ModalSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4 p-8">
      <div className="h-4 w-16 animate-pulse rounded bg-[var(--surface-hover)]" />
      <div className="h-7 w-3/4 animate-pulse rounded bg-[var(--surface-hover)]" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-4 w-full animate-pulse rounded bg-[var(--surface-hover)]" />
        ))}
      </div>
    </div>
  )
}

// ── EditableTitle ─────────────────────────────────────────────────────────────

function EditableTitle({ issue, projectKey }: { issue: Issue; projectKey: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(issue.title)
  const { mutate: updateIssue } = useUpdateIssue(projectKey, issue.identifier)

  useKeyboardShortcut('e', () => {
    setDraft(issue.title)
    setEditing(true)
  }, { enabled: !editing })

  function save() {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== issue.title) {
      updateIssue({ title: trimmed }, { onSuccess: () => toast.success('Title saved') })
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <textarea
        autoFocus
        value={draft}
        rows={1}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); save() }
          if (e.key === 'Escape') { e.stopPropagation(); setDraft(issue.title); setEditing(false) }
        }}
        className="w-full resize-none rounded bg-transparent text-[15px] font-semibold leading-snug text-[var(--text-primary)] outline-none ring-1 ring-[var(--accent)]/40 px-1 -mx-1"
      />
    )
  }

  return (
    <h2
      onClick={() => { setDraft(issue.title); setEditing(true) }}
      title="Click to edit (E)"
      className="cursor-text truncate rounded px-1 -mx-1 text-[15px] font-semibold leading-snug text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
    >
      {issue.title}
    </h2>
  )
}

// ── SubIssuesTab ──────────────────────────────────────────────────────────────

function SubIssuesTab({ issue, projectKey }: { issue: Issue; projectKey: string }) {
  const [showAdd, setShowAdd] = useState(false)
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const subIssues = issue.sub_issues ?? []

  return (
    <div>
      {/* Count + add button row */}
      <div className="mb-3 flex items-center justify-between">
        {subIssues.length > 0 && (
          <span className="text-xs text-[var(--text-muted)]">
            {issue.completed_sub_issue_count ?? 0}/{subIssues.length} completed
          </span>
        )}
        <button
          onClick={() => setShowAdd(true)}
          className="ml-auto flex items-center gap-1 rounded border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <Plus size={11} />
          Add subitem
        </button>
      </div>

      {subIssues.length > 0 ? (
        <div className="relative ml-3">
          <div className="absolute bottom-0 left-0 top-0 w-px bg-[var(--border)]" />
          {subIssues.map((sub) => (
            <button
              key={sub.id}
              onClick={() => setActiveIssueId(sub.identifier)}
              className="group relative flex w-full items-center gap-3 border-b border-[var(--border)] py-3 pl-5 pr-3 text-left transition-colors hover:bg-[var(--surface-hover)] last:border-b-0"
            >
              <div className="absolute left-0 top-1/2 h-px w-4 -translate-y-1/2 bg-[var(--border)]" />
              <span className="shrink-0">{SUB_STATUS_ICON[sub.status] ?? SUB_STATUS_ICON.backlog}</span>
              <span className="shrink-0 font-mono text-[11px] font-medium text-[var(--accent)]">{sub.identifier}</span>
              <span className="flex-1 truncate text-[13px] text-[var(--text-primary)]">{sub.title}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                {sub.assignee ? (
                  <>
                    <SubInitials name={sub.assignee.full_name || sub.assignee.email} />
                    <span className="hidden max-w-[80px] truncate text-[11px] text-[var(--text-muted)] sm:block">
                      {sub.assignee.full_name || sub.assignee.email}
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">Unassigned</span>
                )}
              </span>
              <span className="min-w-[80px] shrink-0 text-right text-[11px] text-[var(--text-muted)]">
                {SUB_STATUS_LABEL[sub.status] ?? sub.status}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">No subitems yet.</p>
      )}

      {showAdd && (
        <CreateIssueModal
          projectKey={projectKey}
          parentId={issue.id}
          parentIdentifier={issue.identifier}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  )
}

// ── ModalBody ─────────────────────────────────────────────────────────────────

function ModalBody({ issue, projectKey }: { issue: Issue; projectKey: string }) {
  // Subtasks can themselves have subtasks (Zoho-style nesting), so the
  // Subitems section is shown for every issue, regardless of depth.
  const visibleSectionIds = SECTIONS.map((s) => s.id) as SectionId[]

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef<Partial<Record<SectionId, HTMLDivElement | null>>>({})
  const [activeSectionId, setActiveSectionId] = useState<SectionId>('details')
  const [collapsed, setCollapsed] = useState<Partial<Record<SectionId, boolean>>>({})

  useKeyboardShortcut('s', () => {
    document.querySelector<HTMLButtonElement>('[data-property="status"]')?.click()
  })
  useKeyboardShortcut('p', () => {
    document.querySelector<HTMLButtonElement>('[data-property="priority"]')?.click()
  })
  useKeyboardShortcut('a', () => {
    document.querySelector<HTMLButtonElement>('[data-property="assignee"]')?.click()
  })

  // Scroll spy via IntersectionObserver + bottom-of-scroll fallback
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSectionId(entry.target.id as SectionId)
            break
          }
        }
      },
      { root: container, rootMargin: '-5% 0px -90% 0px', threshold: 0 },
    )
    SECTIONS.forEach(({ id }) => {
      const el = sectionRefs.current[id]
      if (el) observer.observe(el)
    })

    // When scrolled to the bottom, the last sections may never enter the top
    // 10% trigger zone, so we activate the last mounted section manually.
    function onScroll() {
      if (!container) return
      const { scrollTop, scrollHeight, clientHeight } = container
      if (scrollTop + clientHeight >= scrollHeight - 20) {
        for (let i = SECTIONS.length - 1; i >= 0; i--) {
          const el = sectionRefs.current[SECTIONS[i].id]
          if (el) { setActiveSectionId(SECTIONS[i].id); break }
        }
      }
    }
    container.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      observer.disconnect()
      container.removeEventListener('scroll', onScroll)
    }
  }, [issue.id])

  function scrollToSection(id: SectionId) {
    // Auto-expand if collapsed so the section is visible before scrolling
    setCollapsed((prev) => ({ ...prev, [id]: false }))
    setTimeout(() => {
      sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 10)
  }

  function toggleCollapsed(id: SectionId) {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ScrollNavBar
        activeSectionId={activeSectionId}
        visibleSectionIds={visibleSectionIds}
        onNavClick={scrollToSection}
      />

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['details'] = el }}
          id="details" label="Details"
          collapsed={!!collapsed['details']} onToggle={() => toggleCollapsed('details')}
        >
          {issue.creator && (
            <p className="mb-3 text-xs text-[var(--text-muted)]">
              Created by {issue.creator.full_name || issue.creator.email}
              {' · '}{format(new Date(issue.created_at), 'MMM d, yyyy')}
            </p>
          )}
          <IssueProperties issue={issue} projectKey={projectKey} />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['description'] = el }}
          id="description" label="Description"
          collapsed={!!collapsed['description']} onToggle={() => toggleCollapsed('description')}
        >
          <IssueDescription issue={issue} projectKey={projectKey} />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['attachments'] = el }}
          id="attachments" label="Attachments"
          collapsed={!!collapsed['attachments']} onToggle={() => toggleCollapsed('attachments')}
        >
          <AttachmentsSection
            attachments={issue.attachments ?? []}
            projectKey={projectKey}
            identifier={issue.identifier}
          />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['comments'] = el }}
          id="comments" label="Comments"
          collapsed={!!collapsed['comments']} onToggle={() => toggleCollapsed('comments')}
        >
          <IssueComments projectKey={projectKey} identifier={issue.identifier} />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['activity'] = el }}
          id="activity" label="Activity"
          collapsed={!!collapsed['activity']} onToggle={() => toggleCollapsed('activity')}
        >
          <IssueActivity projectKey={projectKey} identifier={issue.identifier} />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['timelog'] = el }}
          id="timelog" label="Log Hours"
          collapsed={!!collapsed['timelog']} onToggle={() => toggleCollapsed('timelog')}
        >
          <TimeLogSection
            projectKey={projectKey}
            identifier={issue.identifier}
            estimateHours={issue.estimate ?? null}
          />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['subitems'] = el }}
          id="subitems" label="Subitems"
          collapsed={!!collapsed['subitems']} onToggle={() => toggleCollapsed('subitems')}
        >
          <SubIssuesTab issue={issue} projectKey={projectKey} />
        </CollapsibleSection>
        <div className="border-b border-dashed border-[var(--border)]" />

        <CollapsibleSection
          ref={(el) => { sectionRefs.current['relations'] = el }}
          id="relations" label="Relations"
          collapsed={!!collapsed['relations']} onToggle={() => toggleCollapsed('relations')}
        >
          <IssueRelations projectKey={projectKey} identifier={issue.identifier} />
        </CollapsibleSection>

      </div>
    </div>
  )
}

// ── IssueDetailPanel (exported shell) ────────────────────────────────────────

export function IssueDetailPanel() {
  const { activeIssueId, setActiveIssueId } = useUiStore()
  const isOpen = !!activeIssueId

  const projectKey = activeIssueId?.replace(/-\d+$/, '') ?? ''
  const { data: issue, isLoading } = useIssue(projectKey, activeIssueId ?? '')

  const [confirmDelete, setConfirmDelete] = useState(false)
  const { mutate: deleteIssue, isPending: isDeleting } = useDeleteIssue(projectKey)

  const close = () => { setConfirmDelete(false); setActiveIssueId(null) }
  useKeyboardShortcut('Escape', close, { enabled: isOpen })

  function handleDelete() {
    if (!activeIssueId) return
    deleteIssue(activeIssueId, { onSuccess: close })
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" aria-modal="true">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-modal-backdrop-in"
        onClick={close}
      />

      {/* Centered modal */}
      <div className={cn(
        'relative z-10 flex h-[90vh] w-[90vw] max-w-[1100px] flex-col',
        'rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-2xl',
        'animate-modal-panel-in',
      )}>
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] px-5">
          {issue?.parent && (
            <button
              onClick={() => setActiveIssueId(issue.parent!.identifier)}
              className="flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft size={12} />
              <span className="font-mono">{issue.parent.identifier}</span>
            </button>
          )}

          <span className="shrink-0 font-mono text-xs font-semibold text-[var(--text-muted)]">
            {activeIssueId}
          </span>

          <div className="min-w-0 flex-1">
            {issue ? (
              <EditableTitle issue={issue} projectKey={projectKey} />
            ) : (
              <div className="h-4 w-1/2 animate-pulse rounded bg-[var(--surface-hover)]" />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {issue && <FavoriteButton targetType="issue" targetId={issue.id} />}
            <RoleGuard roles={[MemberRole.OWNER, MemberRole.ADMIN]}>
              {confirmDelete ? (
                <div className="flex items-center gap-1.5 rounded border border-red-500/20 bg-red-500/10 px-2 py-0.5">
                  <span className="text-xs font-medium text-red-400">
                    {(issue?.sub_issue_count ?? 0) > 0
                      ? `Delete + ${issue!.sub_issue_count} subtasks?`
                      : 'Delete?'}
                  </span>
                  <button
                    onClick={handleDelete}
                    disabled={isDeleting}
                    className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    {isDeleting ? 'Deleting…' : 'Delete'}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="rounded px-1.5 py-0.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/10"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-400"
                  aria-label="Delete task"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </RoleGuard>
            <button
              onClick={close}
              className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        {isLoading || !issue
          ? <ModalSkeleton />
          : <ModalBody key={activeIssueId} issue={issue} projectKey={projectKey} />
        }
      </div>
    </div>
  )
}
