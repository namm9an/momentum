import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Users, Bell, CheckCircle2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { projectApi } from '@/modules/project/services/projectApi'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'
import { apiClient } from '@/shared/lib/api'
import { MemberRole } from '@/shared/types/enums'
import { cn } from '@/shared/lib/utils'
import { Avatar } from '@/shared/components/ui/Avatar'
import { DashboardContent } from '@/modules/dashboard/components/DashboardPage'
import type { Project } from '@/shared/types/models'

// ─── No-team empty state ──────────────────────────────────────────────────────

function NoTeamState({
  projects,
  admins,
  slug,
}: {
  projects: Project[]
  admins: Array<{ name: string; email: string; role: string }>
  slug: string
}) {
  const queryClient = useQueryClient()

  const { data: requestStatus, isLoading: statusLoading } = useQuery({
    queryKey: ['notify-owner-status', slug],
    queryFn: () =>
      apiClient.get(`/workspaces/${slug}/notify-owner/`).then((r) => r.data as {
        pending: boolean
        requested_at: string | null
        can_remind_at: string | null
      }),
    enabled: !!slug,
  })

  const notify = useMutation({
    mutationFn: () => apiClient.post(`/workspaces/${slug}/notify-owner/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notify-owner-status', slug] })
      toast.success("Owner notified — they'll add you to a team shortly.")
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ['notify-owner-status', slug] })
      toast.error('Could not send notification. Try again.')
    },
  })

  const canRemindAt = requestStatus?.can_remind_at
    ? new Date(requestStatus.can_remind_at).getTime()
    : null
  const cooldownActive = requestStatus?.pending && canRemindAt !== null && Date.now() < canRemindAt
  const canRemind = requestStatus?.pending && canRemindAt !== null && Date.now() >= canRemindAt
  const buttonState = notify.isPending || statusLoading
    ? 'loading'
    : cooldownActive
    ? 'waiting'
    : canRemind
    ? 'remind'
    : 'idle'

  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-16">
      <div className="relative mb-7">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <Users size={26} className="text-[var(--text-muted)] opacity-40" />
        </div>
        <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-40" />
          <span className="relative h-2 w-2 rounded-full bg-amber-400" />
        </span>
      </div>

      <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.15em] text-[var(--text-muted)] opacity-40">
        Team Assignment
      </p>
      <h2 className="mb-3 text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
        You're not part of any team yet
      </h2>
      <p className="mb-8 max-w-[340px] text-center text-[13px] leading-[1.65] text-[var(--text-muted)]">
        Your workspace owner or admin needs to add you to a team.
        Reach out to them directly — once you're in, your tasks and sprint will appear here.
      </p>

      {admins.length > 0 && (
        <div className="mb-5 w-full max-w-[320px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="border-b border-[var(--border)] px-4 py-2.5">
            <span className="text-[9px] font-bold uppercase tracking-[0.13em] text-[var(--text-muted)]">
              Who to contact
            </span>
          </div>
          {admins.map(a => (
            <div
              key={a.email}
              className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--surface-hover)]"
            >
              <Avatar name={a.name || a.email} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                  {a.name || a.email}
                </p>
                <p className="truncate text-[10px] text-[var(--text-muted)]">{a.email}</p>
              </div>
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                  a.role === 'owner'
                    ? 'bg-amber-500/10 text-amber-400'
                    : 'bg-blue-500/10 text-blue-400',
                )}
              >
                {a.role}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Notify owner button */}
      <button
        onClick={() => notify.mutate()}
        disabled={buttonState === 'loading' || buttonState === 'waiting'}
        className={cn(
          'mb-8 flex items-center gap-2 rounded-xl px-5 py-2.5 text-[12px] font-semibold transition-all',
          buttonState === 'waiting'
            ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 cursor-default'
            : buttonState === 'remind'
            ? 'border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 active:scale-[0.98]'
            : buttonState === 'loading'
            ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] opacity-60 cursor-wait'
            : 'border border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 active:scale-[0.98]',
        )}
      >
        {buttonState === 'loading' ? (
          <Loader2 size={13} className="animate-spin" />
        ) : buttonState === 'waiting' ? (
          <CheckCircle2 size={13} />
        ) : (
          <Bell size={13} />
        )}
        {buttonState === 'waiting'
          ? 'Request sent — waiting for approval'
          : buttonState === 'remind'
          ? 'Send reminder'
          : 'Notify owner to add me'}
      </button>

      {projects.length > 0 && (
        <div className="w-full max-w-[320px]">
          <p className="mb-3 text-center text-[9px] font-bold uppercase tracking-[0.13em] text-[var(--text-muted)] opacity-40">
            Teams in your workspace
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {projects.map(p => (
              <Link
                key={p.id}
                to={`/app/projects/${p.key}/board`}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: p.color || '#6b7280' }}
                />
                {p.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export function PersonalDashboard() {
  const myRole = useMyRole()
  const isElevated = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN
  const workspace = useCurrentWorkspace()

  const [selectedProjectKey, setSelectedProjectKey] = useState<string | null>(null)

  const { data: allProjects = [] } = useProjects()
  const { data: members = [] } = useMembers()

  const { data: myMemberships = [], isLoading: membershipsLoading } = useQuery({
    queryKey: ['project-memberships', 'mine'],
    queryFn: () => projectApi.myMemberships(),
  })

  const switcherProjects = isElevated ? allProjects : myMemberships

  const admins = members
    .filter(m => m.role === 'owner' || m.role === 'admin')
    .map(m => ({ name: m.user.full_name || '', email: m.user.email, role: m.role }))

  if (membershipsLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 size={18} className="animate-spin text-[var(--text-muted)]" />
      </div>
    )
  }

  if (!isElevated && myMemberships.length === 0) {
    return <NoTeamState projects={allProjects} admins={admins} slug={workspace?.slug ?? ''} />
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Team switcher — all members */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--border)] px-5 py-2.5">
        <button
          onClick={() => setSelectedProjectKey(null)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors',
            !selectedProjectKey
              ? 'bg-[var(--accent)] text-white'
              : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
          )}
        >
          Personal
        </button>
        {switcherProjects.map(p => (
          <button
            key={p.id}
            onClick={() => setSelectedProjectKey(p.key)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors',
              selectedProjectKey === p.key
                ? 'border border-[var(--border)] bg-[var(--surface-hover)] text-[var(--text-primary)]'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
            )}
          >
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: p.color || '#6b7280' }}
            />
            {p.key}
          </button>
        ))}
      </div>

      {/* Rich dashboard content — recharts KPI cards, tables, activity feed */}
      <DashboardContent projectKey={selectedProjectKey} />
    </div>
  )
}
