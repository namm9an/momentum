import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Settings2, Workflow, Trash2, Users, Crown, Shield, User, UserPlus, ChevronDown } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { useProject, useDeleteProject, useProjectMembers, useAddProjectMember, useRemoveProjectMember } from '@/modules/project/hooks/useProjects'
import { WorkflowSettings } from '@/modules/project/components/WorkflowSettings'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'
import { MemberRole } from '@/shared/types/enums'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { Avatar } from '@/shared/components/ui/Avatar'

// ─── General tab ─────────────────────────────────────────────────────────────

function inputCn(extra = '') {
  return cn(
    'w-full rounded-lg border border-[var(--border)] bg-[var(--background)]',
    'px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)]',
    'outline-none transition-colors focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20',
    extra,
  )
}

function SectionCard({ title, description, children }: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-6 py-4">
        <h3 className="font-semibold text-[var(--text-primary)]">{title}</h3>
        {description && (
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">{description}</p>
        )}
      </div>
      <div className="px-6 py-5">{children}</div>
    </div>
  )
}

function FieldRow({ label, hint, children }: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="grid grid-cols-[1fr_2fr] items-start gap-6">
      <div>
        <p className="text-sm font-medium text-[var(--text-secondary)]">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-[var(--text-muted)]">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  )
}

function GeneralSettings({ projectKey }: { projectKey: string }) {
  const { data: project, isLoading } = useProject(projectKey)

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-lg bg-[var(--surface-hover)]" />
        ))}
      </div>
    )
  }

  if (!project) return null

  return (
    <div className="space-y-6">
      <SectionCard title="Project details" description="Basic information about this project.">
        <div className="space-y-5">
          <FieldRow label="Name">
            <input
              type="text"
              disabled
              value={project.name}
              className={inputCn('cursor-not-allowed opacity-50')}
            />
          </FieldRow>

          <div className="border-t border-[var(--border)]" />

          <FieldRow label="Key" hint="Short identifier used in task IDs">
            <input
              type="text"
              disabled
              value={project.key}
              className={inputCn('cursor-not-allowed font-mono opacity-50')}
            />
          </FieldRow>

          <div className="border-t border-[var(--border)]" />

          <FieldRow label="Description">
            <textarea
              disabled
              value={project.description ?? ''}
              rows={3}
              className={inputCn('resize-none cursor-not-allowed opacity-50')}
              placeholder="No description"
            />
          </FieldRow>
        </div>
      </SectionCard>
      <DangerZone projectKey={projectKey} />
    </div>
  )
}

// ─── Danger zone ─────────────────────────────────────────────────────────────

function DangerZone({ projectKey }: { projectKey: string }) {
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const { mutate: deleteProject, isPending } = useDeleteProject()

  function handleDelete() {
    deleteProject(projectKey, {
      onSuccess: () => navigate('/app/projects'),
    })
  }

  return (
    <RoleGuard roles={[MemberRole.OWNER]}>
      <div className="rounded-xl border border-red-500/30 bg-[var(--surface)]">
        <div className="border-b border-red-500/20 px-6 py-4">
          <h3 className="font-semibold text-red-500">Danger Zone</h3>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            Irreversible actions — proceed with caution.
          </p>
        </div>
        <div className="flex items-center justify-between px-6 py-5">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Delete this team</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Permanently deletes all tasks, sprints, and data for this team.
            </p>
          </div>
          {confirm ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">Are you sure?</span>
              <button
                onClick={handleDelete}
                disabled={isPending}
                className="rounded-lg border border-red-500 bg-red-500 px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                {isPending ? 'Deleting…' : 'Yes, delete'}
              </button>
              <button
                onClick={() => setConfirm(false)}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirm(true)}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-500 transition-colors hover:bg-red-500/10"
            >
              <Trash2 size={13} />
              Delete team
            </button>
          )}
        </div>
      </div>
    </RoleGuard>
  )
}

// ─── Members tab ─────────────────────────────────────────────────────────────

const ROLE_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  owner: { label: 'Owner', icon: <Crown size={11} />, color: 'bg-purple-500/10 text-purple-600' },
  admin: { label: 'Admin', icon: <Shield size={11} />, color: 'bg-blue-500/10 text-blue-600' },
  member: { label: 'Member', icon: <User size={11} />, color: 'bg-[var(--surface-hover)] text-[var(--text-muted)]' },
}

function MembersTab({ projectKey }: { projectKey: string }) {
  const { data: projectMembers = [], isLoading } = useProjectMembers(projectKey)
  const { mutate: addMember, isPending: adding } = useAddProjectMember(projectKey)
  const { mutate: removeMember, isPending: removing } = useRemoveProjectMember(projectKey)
  const { data: orgMembers = [] } = useMembers()
  const myRole = useMyRole()
  const canManage = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [showPicker, setShowPicker] = useState(false)
  const [showWorkspace, setShowWorkspace] = useState(false)

  const memberUserIds = new Set(projectMembers.map((m) => m.user.id))
  const addableMembers = orgMembers.filter((m) => !memberUserIds.has(m.user.id))

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-[var(--surface-hover)]" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header + Add button */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-[var(--text-primary)]">Team Members</h3>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            {projectMembers.length} {projectMembers.length === 1 ? 'member' : 'members'} on this team
          </p>
        </div>
        {canManage && (
          <div className="relative">
            <button
              onClick={() => setShowPicker((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <UserPlus size={13} />
              Add member
              <ChevronDown size={11} className={cn('transition-transform', showPicker && 'rotate-180')} />
            </button>
            {showPicker && (
              <div className="absolute right-0 top-full z-20 mt-1 w-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg">
                {addableMembers.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[var(--text-muted)]">All workspace members are already on this project.</p>
                ) : (
                  <ul className="max-h-60 overflow-y-auto py-1">
                    {addableMembers.map((m) => (
                      <li key={m.id}>
                        <button
                          disabled={adding}
                          onClick={() => {
                            addMember({ userId: m.user.id })
                            setShowPicker(false)
                          }}
                          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-[var(--surface-hover)] disabled:opacity-50"
                        >
                          <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[var(--text-primary)]">{m.user.full_name || m.user.email}</p>
                            {m.user.full_name && <p className="truncate text-[10px] text-[var(--text-muted)]">{m.user.email}</p>}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Member list */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        {projectMembers.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-[var(--text-muted)]">
            No members yet. Use "Add member" to add people from your workspace to this team.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {projectMembers.map((m) => {
              const meta = ROLE_META[m.role] ?? ROLE_META.member
              return (
                <li key={m.id} className="flex items-center gap-3 px-6 py-3.5">
                  <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {m.user.full_name || m.user.email}
                    </p>
                    {m.user.full_name && (
                      <p className="truncate text-xs text-[var(--text-muted)]">{m.user.email}</p>
                    )}
                  </div>
                  <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', meta.color)}>
                    {meta.icon}{meta.label}
                  </span>
                  {canManage && (
                    confirmId === m.id ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-[var(--text-muted)]">Remove?</span>
                        <button
                          onClick={() => removeMember(m.id, { onSuccess: () => setConfirmId(null) })}
                          disabled={removing}
                          className="rounded px-2 py-0.5 text-xs font-medium text-red-500 hover:bg-red-500/10 disabled:opacity-50"
                        >
                          {removing ? '…' : 'Yes'}
                        </button>
                        <button
                          onClick={() => setConfirmId(null)}
                          className="rounded px-2 py-0.5 text-xs text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmId(m.id)}
                        className="rounded p-1.5 text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-500"
                        aria-label="Remove member"
                      >
                        <Trash2 size={13} />
                      </button>
                    )
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Workspace members */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <button
          onClick={() => setShowWorkspace((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left"
        >
          <div>
            <h3 className="font-semibold text-[var(--text-primary)]">All Workspace Members</h3>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              {orgMembers.length} {orgMembers.length === 1 ? 'person' : 'people'} in your workspace
            </p>
          </div>
          <ChevronDown size={15} className={cn('text-[var(--text-muted)] transition-transform', showWorkspace && 'rotate-180')} />
        </button>
        {showWorkspace && (
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {orgMembers.map((m) => {
              const meta = ROLE_META[m.role] ?? ROLE_META.member
              const onTeam = memberUserIds.has(m.user.id)
              return (
                <li key={m.id} className="flex items-center gap-3 px-6 py-3">
                  <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">{m.user.full_name || m.user.email}</p>
                    {m.user.full_name && <p className="truncate text-xs text-[var(--text-muted)]">{m.user.email}</p>}
                  </div>
                  <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', meta.color)}>
                    {meta.icon}{meta.label}
                  </span>
                  {onTeam ? (
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600">On team</span>
                  ) : canManage ? (
                    <button
                      disabled={adding}
                      onClick={() => addMember({ userId: m.user.id })}
                      className="rounded-lg border border-[var(--border)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-50"
                    >
                      Add to team
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

// ─── Workflow tab ─────────────────────────────────────────────────────────────

function WorkflowTab({ projectKey }: { projectKey: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-6 py-4">
        <h3 className="font-semibold text-[var(--text-primary)]">Workflow</h3>
        <p className="mt-0.5 text-sm text-[var(--text-muted)]">
          Manage the workflow states used by tasks in this project.
        </p>
      </div>
      <div className="px-6 py-5">
        <WorkflowSettings projectKey={projectKey} />
      </div>
    </div>
  )
}

// ─── Page shell ───────────────────────────────────────────────────────────────

type Tab = 'general' | 'workflow' | 'members'

const ALL_TABS: { id: Tab; label: string; icon: React.ReactNode; minRole?: MemberRole }[] = [
  { id: 'general',  label: 'General',  icon: <Settings2 size={16} /> },
  { id: 'workflow', label: 'Workflow', icon: <Workflow  size={16} /> },
  { id: 'members',  label: 'Members',  icon: <Users    size={16} />, minRole: MemberRole.ADMIN },
]

export function ProjectSettingsPage() {
  const { key = '' } = useParams<{ key: string }>()
  const [tab, setTab] = useState<Tab>('general')
  const myRole = useMyRole()

  const tabs = ALL_TABS.filter((t) => {
    if (!t.minRole) return true
    const hierarchy: Record<string, number> = { owner: 3, admin: 2, member: 1 }
    return (hierarchy[myRole ?? ''] ?? 0) >= (hierarchy[t.minRole] ?? 0)
  })

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Team Settings</h1>
        <p className="mt-0.5 text-sm text-[var(--text-muted)]">
          Manage settings and workflow for this team.
        </p>
      </div>

      <div className="flex gap-8">
        {/* Left nav */}
        <nav className="w-44 shrink-0">
          <ul className="space-y-0.5">
            {tabs.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
                    tab === t.id
                      ? 'bg-[var(--surface-hover)] font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="shrink-0">{t.icon}</span>
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        {/* Content */}
        <div className="min-w-0 flex-1">
          {tab === 'general'  && <GeneralSettings projectKey={key} />}
          {tab === 'workflow' && <WorkflowTab projectKey={key} />}
          {tab === 'members'  && <MembersTab projectKey={key} />}
        </div>
      </div>
    </div>
  )
}
