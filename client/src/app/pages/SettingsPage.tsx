import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Building2, Check, Loader2,
  UserCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/shared/lib/utils'
import { queryKeys } from '@/shared/lib/queryClient'
import { apiClient, getAccessToken } from '@/shared/lib/api'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import { useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { workspaceApi } from '@/modules/workspace/services/workspaceApi'
import { useWorkspaceStore } from '@/modules/workspace/stores/workspaceStore'
import { Avatar } from '@/shared/components/ui/Avatar'
import { MemberRole } from '@/shared/types/enums'
import type { User as UserType } from '@/shared/types/models'

// ─── helpers ────────────────────────────────────────────────────────────────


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

function inputCn(extra = '') {
  return cn(
    'w-full rounded-lg border border-[var(--border)] bg-[var(--background)]',
    'px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)]',
    'outline-none transition-colors focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20',
    extra,
  )
}


function SaveButton({ loading, saved }: { loading: boolean; saved: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className={cn(
        'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors',
        'bg-[var(--accent)] hover:bg-[var(--accent-hover)]',
        'disabled:cursor-not-allowed disabled:opacity-60',
      )}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : saved ? <Check size={14} /> : null}
      {loading ? 'Saving…' : saved ? 'Saved' : 'Save changes'}
    </button>
  )
}

// ─── Profile tab ────────────────────────────────────────────────────────────

function ProfileSettings() {
  const { user, setAuth } = useAuthStore()
  const [fullName, setFullName] = useState(user?.full_name ?? '')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url ?? '')
  const [saved, setSaved] = useState(false)
  const qc = useQueryClient()

  const mutation = useMutation({
    mutationFn: (data: { full_name?: string; avatar_url?: string }) =>
      apiClient.patch<UserType>('/auth/me/', data).then((r) => r.data),
    onSuccess: (updated) => {
      const token = getAccessToken() ?? ''
      setAuth(updated, token)
      qc.setQueryData(queryKeys.auth.me(), updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    },
    onError: () => toast.error('Failed to save profile'),
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    mutation.mutate({ full_name: fullName, avatar_url: avatarUrl || undefined })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <SectionCard title="Public profile" description="Your name and avatar are visible to all workspace members.">
        <div className="space-y-5">
          <FieldRow label="Avatar" hint="URL of your profile picture">
            <div className="flex items-center gap-4">
              <Avatar src={avatarUrl || null} name={fullName || user?.email} size="lg" />
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                className={inputCn('flex-1')}
                placeholder="https://example.com/avatar.png"
              />
            </div>
          </FieldRow>

          <div className="border-t border-[var(--border)]" />

          <FieldRow label="Full name">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputCn()}
              placeholder="Your full name"
            />
          </FieldRow>

          <FieldRow label="Email" hint="Email cannot be changed">
            <input
              type="email"
              disabled
              value={user?.email ?? ''}
              className={inputCn('cursor-not-allowed opacity-50')}
            />
          </FieldRow>
        </div>
      </SectionCard>

      <div className="flex justify-end">
        <SaveButton loading={mutation.isPending} saved={saved} />
      </div>
    </form>
  )
}

// ─── Workspace tab ───────────────────────────────────────────────────────────

function WorkspaceSettings() {
  const workspace = useCurrentWorkspace()
  const setCurrentWorkspace = useWorkspaceStore((s) => s.setCurrentWorkspace)
  const qc = useQueryClient()
  const [name, setName] = useState(workspace?.name ?? '')
  const [logoUrl, setLogoUrl] = useState(workspace?.logo_url ?? '')
  const [saved, setSaved] = useState(false)

  const mutation = useMutation({
    mutationFn: (data: { name?: string; logo_url?: string }) =>
      workspaceApi.update(workspace!.slug, data),
    onSuccess: (updated) => {
      setCurrentWorkspace(updated)
      qc.invalidateQueries({ queryKey: queryKeys.workspaces.all() })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    },
    onError: () => toast.error('Failed to update workspace'),
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    mutation.mutate({ name, logo_url: logoUrl || undefined })
  }

  if (!workspace) return null

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <SectionCard title="Workspace details" description="Update your workspace name and logo.">
        <div className="space-y-5">
          <FieldRow label="Logo" hint="URL of your workspace logo">
            <div className="flex items-center gap-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-sm font-bold text-white">
                {logoUrl ? (
                  <img src={logoUrl} alt="logo" className="h-9 w-9 rounded-lg object-cover" />
                ) : (
                  workspace.name.charAt(0).toUpperCase()
                )}
              </div>
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                className={inputCn('flex-1')}
                placeholder="https://example.com/logo.png"
              />
            </div>
          </FieldRow>

          <div className="border-t border-[var(--border)]" />

          <FieldRow label="Workspace name">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputCn()}
              placeholder="My Workspace"
            />
          </FieldRow>

          <FieldRow label="URL slug" hint="Cannot be changed after creation">
            <input
              type="text"
              disabled
              value={workspace.slug}
              className={inputCn('cursor-not-allowed font-mono opacity-50')}
            />
          </FieldRow>
        </div>
      </SectionCard>

      <div className="flex justify-end">
        <SaveButton loading={mutation.isPending} saved={saved} />
      </div>
    </form>
  )
}

// ─── Page shell ──────────────────────────────────────────────────────────────

type Tab = 'profile' | 'workspace'

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'profile',   label: 'Profile',   icon: <UserCircle size={16} /> },
  { id: 'workspace', label: 'Workspace', icon: <Building2  size={16} /> },
]

export function SettingsPage({ initialTab = 'profile' }: { initialTab?: Tab } = {}) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const myRole = useMyRole()

  const visibleTabs = TABS.filter((t) => {
    if (t.id === 'workspace') return myRole === MemberRole.OWNER
    return true
  })

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Settings</h1>
        <p className="mt-0.5 text-sm text-[var(--text-muted)]">
          Manage your profile, workspace, and team.
        </p>
      </div>

      <div className="flex gap-8">
        {/* Left nav */}
        <nav className="w-44 shrink-0">
          <ul className="space-y-0.5">
            {visibleTabs.map((t) => (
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
          {tab === 'profile'   && <ProfileSettings />}
          {tab === 'workspace' && <WorkspaceSettings />}
        </div>
      </div>
    </div>
  )
}
