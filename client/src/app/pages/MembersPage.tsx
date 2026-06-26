import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { UserPlus, Trash2, Loader2, Mail, X, ArrowDown } from 'lucide-react'
import * as Popover from '@radix-ui/react-popover'
import toast from 'react-hot-toast'
import { format, formatDistanceToNow, parseISO, differenceInHours } from 'date-fns'
import { cn } from '@/shared/lib/utils'
import { queryKeys } from '@/shared/lib/queryClient'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'
import { useMembers, usePendingInvites } from '@/modules/workspace/hooks/useMembers'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { workspaceApi } from '@/modules/workspace/services/workspaceApi'
import { useUiStore } from '@/shared/stores/uiStore'
import { Avatar } from '@/shared/components/ui/Avatar'
import { MemberRole } from '@/shared/types/enums'

// ─── constants & configurations ───────────────────────────────────────────────

const ROLE_LABEL: Record<MemberRole, string> = {
  [MemberRole.OWNER]:  'Owner',
  [MemberRole.ADMIN]:  'Admin',
  [MemberRole.MEMBER]: 'Member',
}

const ROLE_INDICATOR: Record<MemberRole, { dot: string; pill: string }> = {
  [MemberRole.OWNER]: {
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    pill: 'bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 dark:border-emerald-500/30'
  },
  [MemberRole.ADMIN]: {
    dot: 'bg-amber-500 dark:bg-amber-400',
    pill: 'bg-amber-500/10 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 dark:border-amber-500/30'
  },
  [MemberRole.MEMBER]: {
    dot: 'bg-zinc-500 dark:bg-zinc-400',
    pill: 'bg-zinc-500/10 dark:bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border border-zinc-500/20 dark:border-zinc-500/30'
  }
}

const PASTEL_THEMES = [
  { bg: 'bg-purple-500/10 dark:bg-purple-500/15', border: 'border-purple-500/20 dark:border-purple-500/30', text: 'text-purple-600 dark:text-purple-400' },
  { bg: 'bg-blue-500/10 dark:bg-blue-500/15', border: 'border-blue-500/20 dark:border-blue-500/30', text: 'text-blue-600 dark:text-blue-400' },
  { bg: 'bg-emerald-500/10 dark:bg-emerald-500/15', border: 'border-emerald-500/20 dark:border-emerald-500/30', text: 'text-emerald-600 dark:text-emerald-400' },
  { bg: 'bg-rose-500/10 dark:bg-rose-500/15', border: 'border-rose-500/20 dark:border-rose-500/30', text: 'text-rose-600 dark:text-rose-400' },
  { bg: 'bg-indigo-500/10 dark:bg-indigo-500/15', border: 'border-indigo-500/20 dark:border-indigo-500/30', text: 'text-indigo-600 dark:text-indigo-400' },
  { bg: 'bg-pink-500/10 dark:bg-pink-500/15', border: 'border-pink-500/20 dark:border-pink-500/30', text: 'text-pink-600 dark:text-pink-400' },
  { bg: 'bg-amber-500/10 dark:bg-amber-500/15', border: 'border-amber-500/20 dark:border-amber-500/30', text: 'text-amber-600 dark:text-amber-400' },
  { bg: 'bg-sky-500/10 dark:bg-sky-500/15', border: 'border-sky-500/20 dark:border-sky-500/30', text: 'text-sky-600 dark:text-sky-400' },
]

// ─── helpers ─────────────────────────────────────────────────────────────────

function getProjectTheme(key: string) {
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = key.charCodeAt(i) + ((hash << 5) - hash)
  }
  const index = Math.abs(hash) % PASTEL_THEMES.length
  return PASTEL_THEMES[index]
}

function getUsernameHandle(user: { email: string; full_name?: string }) {
  const localPart = user.email.split('@')[0]
  return `@${localPart}`
}

function smartDate(iso: string): string {
  const d = parseISO(iso)
  if (Math.abs(differenceInHours(new Date(), d)) < 24) {
    return formatDistanceToNow(d, { addSuffix: true })
  }
  return format(d, 'MMM d, yyyy')
}

// ─── component ───────────────────────────────────────────────────────────────

export function MembersPage() {
  const workspace     = useCurrentWorkspace()
  const myRole        = useMyRole()
  const { data: members = [], isLoading } = useMembers()
  const { data: pendingInvites = [] }     = usePendingInvites()
  const qc            = useQueryClient()
  const navigate      = useNavigate()
  const currentUserId = useAuthStore.getState().user?.id
  const setActiveIssueId = useUiStore(s => s.setActiveIssueId)

  const [showInvite,      setShowInvite]      = useState(false)
  const [inviteEmail,     setInviteEmail]     = useState('')
  const [inviteRole,      setInviteRole]      = useState<MemberRole>(MemberRole.MEMBER)
  const [removingId,      setRemovingId]      = useState<string | null>(null)
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null)
  const [selectedIds,     setSelectedIds]     = useState<Set<string>>(new Set())

  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const canManage = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN
  const isOwner   = myRole === MemberRole.OWNER
  const slug      = workspace?.slug ?? ''

  const invalidateMembers = () => qc.invalidateQueries({ queryKey: queryKeys.workspaces.members(slug) })
  const invalidateInvites = () => qc.invalidateQueries({ queryKey: queryKeys.workspaces.pendingInvites(slug) })

  function openCard(id: string) {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = setTimeout(() => setHoveredMemberId(id), 200)
  }

  function closeCard() {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    closeTimerRef.current = setTimeout(() => setHoveredMemberId(null), 150)
  }

  function closeCardNow() {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    setHoveredMemberId(null)
  }

  const toggleAll = () => {
    if (selectedIds.size === members.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(members.map(m => m.id)))
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const inviteMutation = useMutation({
    mutationFn: () => workspaceApi.inviteMember(workspace!.slug, { email: inviteEmail, role: inviteRole }),
    onSuccess: () => {
      setInviteEmail(''); setInviteRole(MemberRole.MEMBER); setShowInvite(false)
      invalidateMembers(); invalidateInvites()
      toast.success('Invitation sent')
    },
    onError: (err: unknown) => toast.error((err as { message?: string })?.message ?? 'Failed to send invite'),
  })

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => workspaceApi.updateMemberRole(id, role),
    onSuccess: () => { invalidateMembers(); toast.success('Role updated') },
    onError: () => toast.error('Failed to update role'),
  })

  const removeMutation = useMutation({
    mutationFn: (id: string) => workspaceApi.removeMember(id),
    onSuccess: () => { setRemovingId(null); invalidateMembers(); toast.success('Member removed') },
    onError: () => { setRemovingId(null); toast.error('Failed to remove') },
  })

  const cancelInviteMutation = useMutation({
    mutationFn: (id: string) => workspaceApi.cancelInvite(workspace!.slug, id),
    onSuccess: () => { invalidateInvites(); toast.success('Invite revoked') },
    onError: () => toast.error('Failed to revoke invite'),
  })

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">

      {/* ── Page header ── */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2.5">
          Workspace Members
          <span className="bg-[var(--surface-hover)] text-xs px-2.5 py-0.5 rounded-full font-medium text-[var(--text-muted)]">
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </span>
        </h1>
        {canManage && (
          <button
            onClick={() => setShowInvite(v => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs text-[var(--text-secondary)] font-medium transition-colors hover:bg-[var(--surface-hover)]"
          >
            <UserPlus size={13} />
            Invite Member
          </button>
        )}
      </div>

      {/* ── Invite form ── */}
      {showInvite && (
        <div className="mb-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
          <form onSubmit={(e) => { e.preventDefault(); inviteMutation.mutate() }} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1 space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">Email</label>
              <input
                type="email" required value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@e2enetworks.com"
                className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">Role</label>
              <select
                value={inviteRole} onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                {isOwner && <option value={MemberRole.OWNER}>Owner</option>}
                {isOwner && <option value={MemberRole.ADMIN}>Admin</option>}
                <option value={MemberRole.MEMBER}>Member</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowInvite(false)}
                className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                Cancel
              </button>
              <button type="submit" disabled={inviteMutation.isPending}
                className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-hover)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] disabled:opacity-50">
                {inviteMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />}
                Send
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Members Table (No Card Panel) ── */}
      <div className="overflow-x-auto w-full">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border)] text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)] select-none">
              <th className="w-12 px-4 py-3 text-center align-middle">
                <input
                  type="checkbox"
                  checked={members.length > 0 && selectedIds.size === members.length}
                  onChange={toggleAll}
                  className="rounded border-[var(--border)] bg-[var(--background)] text-[var(--accent)] focus:ring-[var(--accent)] h-3.5 w-3.5 cursor-pointer opacity-70 transition-opacity hover:opacity-100"
                />
              </th>
              <th className="px-4 py-3 align-middle font-semibold">Name</th>
              <th className="px-4 py-3 align-middle font-semibold">
                <div className="flex items-center gap-1">
                  Status <ArrowDown size={11} className="text-[var(--text-muted)]" />
                </div>
              </th>
              <th className="px-4 py-3 align-middle font-semibold">Email address</th>
              <th className="px-4 py-3 align-middle font-semibold">Teams</th>
              <th className="px-4 py-3 align-middle font-semibold">Workload</th>
              <th className="px-4 py-3 align-middle font-semibold">Date Joined</th>
              <th className="w-12 px-4 py-3 align-middle font-semibold" />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              [1, 2, 3].map(i => (
                <tr key={i} className="border-b border-[var(--border)] last:border-b-0 h-[72px]">
                  <td className="px-4 py-3 text-center align-middle w-12">
                    <div className="mx-auto h-3.5 w-3.5 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 animate-pulse rounded-full bg-[var(--surface-hover)]" />
                      <div className="space-y-1.5">
                        <div className="h-3 w-28 animate-pulse rounded bg-[var(--surface-hover)]" />
                        <div className="h-2 w-16 animate-pulse rounded bg-[var(--surface-hover)]" />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-6 w-16 animate-pulse rounded-full bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-3 w-36 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="flex gap-1">
                      <div className="h-5 w-10 animate-pulse rounded bg-[var(--surface-hover)]" />
                      <div className="h-5 w-12 animate-pulse rounded bg-[var(--surface-hover)]" />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-3 w-16 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-3 w-20 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle w-12" />
                </tr>
              ))
            ) : (
              members.map((m) => {
                const isMe        = m.user.id === currentUserId
                const isThisOwner = m.role === MemberRole.OWNER
                const canEdit     = canManage && !isThisOwner && !isMe
                const firstIssue  = m.active_issues?.[0]
                const config      = ROLE_INDICATOR[m.role as MemberRole] || ROLE_INDICATOR[MemberRole.MEMBER]

                return (
                  <tr
                    key={m.id}
                    className="group border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--surface-hover)]/30 transition-colors h-[72px]"
                  >
                    {/* Col 1: Checkbox */}
                    <td className="w-12 px-4 py-3 text-center align-middle">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(m.id)}
                        onChange={() => toggleSelect(m.id)}
                        className="rounded border-[var(--border)] bg-[var(--background)] text-[var(--accent)] focus:ring-[var(--accent)] h-3.5 w-3.5 cursor-pointer opacity-70 transition-opacity hover:opacity-100"
                      />
                    </td>

                    {/* Col 2: Name with Popover bridge */}
                    <td
                      className="px-4 py-3 align-middle cursor-default"
                      onMouseEnter={() => openCard(m.id)}
                      onMouseLeave={closeCard}
                    >
                      <Popover.Root open={hoveredMemberId === m.id}>
                        <Popover.Trigger asChild>
                          <div className="flex items-center gap-3">
                            <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="sm" className="h-10 w-10 shrink-0 rounded-full" />
                            <div className="min-w-0 flex-1 flex flex-col justify-center">
                              <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {m.user.full_name || m.user.email}
                                {isMe && <span className="ml-1.5 font-normal text-xs text-[var(--text-muted)]">(You)</span>}
                              </span>
                              <span className="truncate text-[11px] text-[var(--text-muted)] mt-0.5">
                                {getUsernameHandle(m.user)}
                              </span>
                            </div>
                          </div>
                        </Popover.Trigger>
                        <Popover.Portal>
                          <Popover.Content
                            side="right"
                            sideOffset={12}
                            align="start"
                            onMouseEnter={() => { if (closeTimerRef.current) clearTimeout(closeTimerRef.current) }}
                            onMouseLeave={closeCard}
                            className="z-50 w-72 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xl transition-all"
                            style={{ outline: 'none' }}
                          >
                            {/* Profile Header */}
                            <div className="mb-3.5 flex items-start gap-3">
                              <Avatar src={m.user.avatar_url} name={m.user.full_name || m.user.email} size="md" className="h-10 w-10 shrink-0 rounded-full" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                  {m.user.full_name || m.user.email}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{m.user.email}</p>
                                <div className="mt-2 flex items-center gap-1.5">
                                  <div className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border border-transparent", config.pill)}>
                                    <span className={cn("h-1 w-1 rounded-full", config.dot)} />
                                    {ROLE_LABEL[m.role as MemberRole]}
                                  </div>
                                  <span className="text-[10px] text-[var(--text-muted)]">· Joined {smartDate(m.created_at)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="mb-3 border-t border-[var(--border)]" />

                            {/* Active tasks */}
                            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                              Assigned Tasks
                            </p>
                            {!m.active_issues || m.active_issues.length === 0 ? (
                              <p className="text-[11px] text-[var(--text-muted)] opacity-60 italic">No active tasks</p>
                            ) : (
                              <div className="space-y-1">
                                {m.active_issues.map(issue => (
                                  <button
                                    key={issue.identifier}
                                    onClick={() => { setActiveIssueId(issue.identifier); closeCardNow() }}
                                    className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-[var(--surface-hover)]"
                                  >
                                    <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{issue.identifier}</span>
                                    <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--text-primary)] hover:text-[var(--accent)] font-medium">{issue.title}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </Popover.Content>
                        </Popover.Portal>
                      </Popover.Root>
                    </td>

                    {/* Col 3: Role / Status */}
                    <td className="px-4 py-3 align-middle">
                      {canEdit ? (
                        <div className="relative inline-flex items-center">
                          <select
                            value={m.role}
                            disabled={roleMutation.isPending}
                            onChange={(e) => roleMutation.mutate({ id: m.id, role: e.target.value })}
                            className={cn(
                              "cursor-pointer appearance-none rounded-full pl-6 pr-6 py-0.5 text-[11px] font-medium border border-transparent outline-none transition-opacity disabled:opacity-50",
                              config.pill
                            )}
                          >
                            {isOwner && <option value={MemberRole.OWNER}>Owner</option>}
                            {isOwner && <option value={MemberRole.ADMIN}>Admin</option>}
                            <option value={MemberRole.MEMBER}>Member</option>
                          </select>
                          <span className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full pointer-events-none", config.dot)} />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[8px] opacity-60 text-current">▼</span>
                        </div>
                      ) : (
                        <div className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border border-transparent", config.pill)}>
                          <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} />
                          {ROLE_LABEL[m.role as MemberRole]}
                        </div>
                      )}
                    </td>

                    {/* Col 4: Email Address */}
                    <td className="px-4 py-3 align-middle">
                      <span className="text-xs text-[var(--text-secondary)] font-mono">{m.user.email}</span>
                    </td>

                    {/* Col 5: Teams */}
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-wrap gap-1.5 max-w-[200px]">
                        {m.projects && m.projects.length > 0 ? (
                          m.projects.slice(0, 3).map(p => {
                            const theme = getProjectTheme(p.key)
                            return (
                              <button
                                key={p.key}
                                title={p.name}
                                onClick={() => navigate(`/app/projects/${p.key}/board`)}
                                className={cn(
                                  "rounded-md border px-2 py-0.5 font-sans text-[11px] font-semibold cursor-pointer transition-all hover:brightness-95 active:scale-95",
                                  theme.bg,
                                  theme.border,
                                  theme.text
                                )}
                              >
                                {p.key}
                              </button>
                            )
                          })
                        ) : (
                          <span className="text-xs text-[var(--text-muted)] opacity-40">—</span>
                        )}
                        {m.projects && m.projects.length > 3 && (
                          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                            +{m.projects.length - 3}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Col 6: Workload */}
                    <td className="px-4 py-3 align-middle">
                      {firstIssue ? (
                        <button
                          onClick={() => setActiveIssueId(firstIssue.identifier)}
                          className={cn(
                            'text-left text-xs font-medium tabular-nums text-[var(--text-muted)] transition-colors hover:text-[var(--accent)] hover:underline',
                            (m.open_issue_count ?? 0) > 10 && 'text-amber-500 hover:text-amber-400 font-semibold',
                          )}
                        >
                          {m.open_issue_count ?? 0} open tasks
                        </button>
                      ) : (
                        <span className="text-xs tabular-nums text-[var(--text-muted)] opacity-60">
                          {m.open_issue_count ?? 0} open tasks
                        </span>
                      )}
                    </td>

                    {/* Col 7: Date Joined */}
                    <td className="px-4 py-3 align-middle">
                      <span className="text-xs text-[var(--text-muted)] font-medium">
                        {m.created_at ? smartDate(m.created_at) : '—'}
                      </span>
                    </td>

                    {/* Col 8: Actions */}
                    <td className="px-4 py-3 align-middle text-right w-12">
                      <div className="flex justify-end">
                        {canEdit && (
                          removingId === m.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => removeMutation.mutate(m.id)}
                                disabled={removeMutation.isPending}
                                className="rounded px-2 py-0.5 text-[11px] font-medium text-red-500 hover:bg-red-500/10"
                              >
                                {removeMutation.isPending ? '…' : 'Confirm'}
                              </button>
                              <button onClick={() => setRemovingId(null)} className="rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setRemovingId(m.id)}
                              className="rounded p-1.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100"
                              title="Remove member"
                            >
                              <Trash2 size={13} />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Pending invites ── */}
      {pendingInvites.length > 0 && (
        <div className="mt-8 overflow-x-auto w-full">
          <div className="border-b border-[var(--border)] px-4 py-3 text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)] select-none">
            Pending Invites · {pendingInvites.length}
          </div>
          <table className="w-full border-collapse text-left">
            <tbody>
              {pendingInvites.map((inv) => {
                const config = ROLE_INDICATOR[inv.role as MemberRole] || ROLE_INDICATOR[MemberRole.MEMBER]
                return (
                  <tr key={inv.id} className="group border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--surface-hover)]/30 transition-colors h-[60px]">
                    <td className="w-12 px-4 py-2.5 text-center align-middle">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--border)] mx-auto">
                        <Mail size={11} className="text-[var(--text-muted)]" />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <span className="text-xs font-semibold text-[var(--text-primary)] font-mono">{inv.email}</span>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium border border-transparent", config.pill)}>
                        <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} />
                        {ROLE_LABEL[inv.role as MemberRole]}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <span className="text-xs text-[var(--text-muted)]">
                        Invited {formatDistanceToNow(parseISO(inv.created_at), { addSuffix: true })}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 align-middle text-right w-12">
                      {canManage && (
                        <button
                          onClick={() => cancelInviteMutation.mutate(inv.id)}
                          disabled={cancelInviteMutation.isPending}
                          className="rounded p-1.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100"
                          title="Revoke invite"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
