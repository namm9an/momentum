import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Layers,
  FolderKanban,
  Timer,
  CircleUser,
  Settings,
  Settings2,
  Inbox,
  PanelLeft,
  FileText,
  Target,
  UserPlus,
  X,
  Loader2,
  Map,
  Bookmark,
  ChevronDown,
  ChevronRight,
  BarChart3,
  Users,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import { useProjectKey } from '@/shared/hooks/useProjectKey'
import { Tooltip } from '@/shared/components/ui/Tooltip'
import { WorkspaceSwitcher } from '@/modules/workspace/components/WorkspaceSwitcher'
import { useWorkspaces } from '@/modules/workspace/hooks/useWorkspace'
import { useNotifications } from '@/modules/notifications/hooks/useNotifications'
import { useFavorites } from '@/modules/favorites'
import { useWorkspaceStore } from '@/modules/workspace/stores/workspaceStore'
import { workspaceApi } from '@/modules/workspace/services/workspaceApi'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { useViews } from '@/modules/views'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { MemberRole } from '@/shared/types/enums'
import { issueApi } from '@/modules/issue/services/issueApi'

interface NavItem {
  label: string
  icon: React.ReactNode
  to: string
  end?: boolean
  badge?: number
}

function SidebarNavLink({ to, icon, label, end, badge }: NavItem) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2 border-l-2 border-transparent pl-2 pr-2.5 py-1 text-sm transition-colors rounded-r-md',
          isActive
            ? 'bg-[var(--sidebar-hover)] text-[var(--sidebar-text)] font-semibold border-[var(--accent)]'
            : 'text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]',
        )
      }
    >
      <span className="size-4 shrink-0">{icon}</span>
      <span className="flex-1">{label}</span>
      {badge != null && badge > 0 && (
        <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-white tabular-nums">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </NavLink>
  )
}

function RailNavLink({ to, icon, label, end, badge }: NavItem) {
  return (
    <Tooltip content={label} delay={300}>
      <NavLink
        to={to}
        end={end}
        aria-label={label}
        className={({ isActive }) =>
          cn(
            'relative flex size-9 items-center justify-center rounded-r-md transition-all',
            isActive
              ? 'bg-[var(--sidebar-hover)] text-[var(--sidebar-text)] border-l-2 border-[var(--accent)]'
              : 'text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]',
          )
        }
      >
        {icon}
        {badge != null && badge > 0 && (
          <span className="absolute right-1 top-1 size-2 rounded-full bg-[var(--accent)]" />
        )}
      </NavLink>
    </Tooltip>
  )
}

function InviteModal({ onClose }: { onClose: () => void }) {
  const workspace = useWorkspaceStore((s) => s.currentWorkspace)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('member')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!workspace) return
    setLoading(true)
    try {
      await workspaceApi.inviteMember(workspace.slug, { email, role })
      toast.success('Invitation sent')
      onClose()
    } catch {
      toast.error('Failed to send invitation')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="font-semibold text-[var(--text-primary)]">Invite member</h2>
          <button
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">Email address</label>
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">Role</label>
            <select
              value={role}
              onChange={e => setRole(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value="admin">Admin</option>
              <option value="member">Member</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white transition-opacity disabled:opacity-50"
            >
              {loading && <Loader2 size={13} className="animate-spin" />}
              Send invite
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function RailSidebar() {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const { data: notifData } = useNotifications()
  const unreadCount = notifData?.unread_count ?? 0
  const myRole = useMyRole()
  const canManageMembers = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN
  return (
    <aside className="flex h-screen w-14 shrink-0 flex-col items-center border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)]">
      <div className="flex h-12 w-full items-center justify-center border-b border-[var(--sidebar-border)]">
        <Tooltip content="Expand sidebar (⌘\)" delay={300}>
          <button
            onClick={toggleSidebar}
            className="rounded p-1.5 text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)] transition-colors"
            aria-label="Expand sidebar"
          >
            <PanelLeft size={16} />
          </button>
        </Tooltip>
      </div>

      <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-2">
        <RailNavLink to="/app/notifications" icon={<Inbox size={17} />} label="Inbox" badge={unreadCount} />
        <RailNavLink to="/app/my-tasks" icon={<CircleUser size={17} />} label="Dashboard" />
        <RailNavLink to="/app/projects" icon={<Layers size={17} />} label="Teams" />
        <RailNavLink to="/app/roadmap" icon={<Map size={17} />} label="Roadmap" />
        <RailNavLink to="/app/views" icon={<Bookmark size={17} />} label="Views" />
      </nav>

      <div className="flex w-full flex-col items-center gap-1 border-t border-[var(--sidebar-border)] py-2">
        {canManageMembers && (
          <RailNavLink to="/app/members" icon={<Users size={17} />} label="Members" />
        )}
        <RailNavLink to="/app/settings" icon={<Settings size={17} />} label="Settings" />
      </div>
    </aside>
  )
}

function SavedViewsList() {
  const { data: views = [] } = useViews()
  const starred = views.filter((v) => v.is_starred)
  const recent = views.filter((v) => !v.is_starred).slice(0, 5)

  if (views.length === 0) return null

  const viewNavLink = (view: { id: string; name: string; issue_count?: number }) => (
    <NavLink
      key={view.id}
      to={`/app/views/${view.id}`}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors',
          isActive
            ? 'bg-[var(--sidebar-hover)] text-[var(--sidebar-text)] font-semibold'
            : 'text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]',
        )
      }
    >
      <span className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
      <span className="truncate">{view.name}</span>
      <span className="ml-auto text-[10px] opacity-60 tabular-nums">{view.issue_count ?? 0}</span>
    </NavLink>
  )

  return (
    <div className="ml-4 flex flex-col gap-0.5 border-l border-[var(--sidebar-border)] pl-2">
      {starred.length > 0 && (
        <>
          <span className="px-2 pt-1 pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--sidebar-text-muted)] opacity-50">
            Starred
          </span>
          {starred.map(viewNavLink)}
        </>
      )}
      {recent.length > 0 && (
        <>
          {starred.length > 0 && (
            <span className="px-2 pt-2 pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--sidebar-text-muted)] opacity-50">
              Views
            </span>
          )}
          {recent.map(viewNavLink)}
        </>
      )}
    </div>
  )
}

export function Sidebar() {
  const key = useProjectKey()
  const navigate = useNavigate()
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  useWorkspaces()
  const { data: notifData } = useNotifications()
  const unreadCount = notifData?.unread_count ?? 0
  const { data: favorites = [] } = useFavorites()
  const [showInvite, setShowInvite] = useState(false)
  const [teamsOpen, setTeamsOpen] = useState(!!key)
  const [viewsOpen, setViewsOpen] = useState(true)
  const { data: projects = [] } = useProjects()
  const myRole = useMyRole()
  const canManageMembers = myRole === MemberRole.OWNER || myRole === MemberRole.ADMIN

  const triageResults = useQueries({
    queries: projects.map((p) => ({
      queryKey: ['issues', p.key, 'triage-queue'],
      queryFn: () => issueApi.list(p.key, { triage_queue: true }),
      staleTime: 60_000,
    })),
  })
  const triageCount = triageResults.reduce((n, r) => n + (r.data?.length ?? 0), 0)

  const projectLinks: NavItem[] = key
    ? [
        {
          label: 'Board',
          icon: <FolderKanban size={16} />,
          to: `/app/projects/${key}/board`,
        },
        {
          label: 'Epics',
          icon: <Target size={16} />,
          to: `/app/projects/${key}/epics`,
        },
        {
          label: 'Sprints',
          icon: <Timer size={16} />,
          to: `/app/projects/${key}/cycles`,
        },
        {
          label: 'Insights',
          icon: <BarChart3 size={16} />,
          to: `/app/projects/${key}/insights`,
        },
        {
          label: 'Settings',
          icon: <Settings2 size={16} />,
          to: `/app/projects/${key}/settings`,
        },
      ]
    : []

  if (!sidebarOpen) return <RailSidebar />

  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)]">
      {/* Header */}
      <div className="flex h-12 items-center border-b border-[var(--sidebar-border)]">
        <div className="flex-1 min-w-0">
          <WorkspaceSwitcher />
        </div>
        <button
          onClick={toggleSidebar}
          className="mr-2 shrink-0 rounded p-1 text-[var(--sidebar-text-muted)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)] transition-colors"
          aria-label="Collapse sidebar"
          title="Collapse sidebar (⌘\)"
        >
          <PanelLeft size={16} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
        <SidebarNavLink
          to="/app/notifications"
          icon={<Inbox size={16} />}
          label="Inbox"
          badge={unreadCount}
        />
        <SidebarNavLink
          to="/app/my-tasks"
          icon={<CircleUser size={16} />}
          label="Dashboard"
        />
        {/* Teams collapsible */}
        <div>
          <div className="flex w-full items-center justify-between rounded-md pr-1 hover:bg-[var(--sidebar-hover)]">
            <NavLink
              to="/app/projects"
              className={({ isActive }) =>
                cn(
                  'flex flex-1 items-center gap-2 px-2.5 py-1 text-sm transition-colors',
                  isActive
                    ? 'text-[var(--sidebar-text)] font-semibold'
                    : 'text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)]',
                )
              }
            >
              <Layers size={16} className="shrink-0" />
              <span className="font-medium">Teams</span>
            </NavLink>
            <button
              onClick={() => setTeamsOpen((o) => !o)}
              className="p-1 text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] rounded hover:bg-[var(--sidebar-hover)]/80"
              aria-label={teamsOpen ? 'Collapse Teams' : 'Expand Teams'}
            >
              {teamsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
          </div>
          {teamsOpen && projects.length > 0 && (
            <div className="ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-[var(--sidebar-border)] pl-2">
              {projects.map((project) => (
                <NavLink
                  key={project.id}
                  to={`/app/projects/${project.key}/epics`}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2 rounded-md px-2 py-1 text-sm transition-colors',
                      isActive
                        ? 'bg-[var(--sidebar-hover)] text-[var(--sidebar-team-text-hover)] font-semibold'
                        : 'text-[var(--sidebar-team-text)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-team-text-hover)]',
                    )
                  }
                >
                  <span
                    className="size-1.5 shrink-0 rounded-full shadow-sm"
                    style={{ backgroundColor: project.color }}
                  />
                  <span className="truncate font-medium">{project.name}</span>
                </NavLink>
              ))}
            </div>
          )}
        </div>

        <SidebarNavLink
          to="/app/roadmap"
          icon={<Map size={16} />}
          label="Roadmap"
        />

        <SidebarNavLink
          to="/app/triage"
          icon={<Inbox size={16} />}
          label="Triage"
          badge={triageCount > 0 ? triageCount : undefined}
        />

        {/* Views collapsible */}
        <div>
          <div className="flex w-full items-center justify-between rounded-md pr-1 hover:bg-[var(--sidebar-hover)]">
            <NavLink
              to="/app/views"
              className={({ isActive }) =>
                cn(
                  'flex flex-1 items-center gap-2 px-2.5 py-1 text-sm transition-colors',
                  isActive
                    ? 'text-[var(--sidebar-text)] font-semibold'
                    : 'text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)]',
                )
              }
            >
              <Bookmark size={16} className="shrink-0" />
              <span className="font-medium">Views</span>
            </NavLink>
            <button
              onClick={() => setViewsOpen((o) => !o)}
              className="p-1 text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] rounded hover:bg-[var(--sidebar-hover)]/80"
              aria-label={viewsOpen ? 'Collapse Views' : 'Expand Views'}
            >
              {viewsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
          </div>
          {viewsOpen && <SavedViewsList />}
        </div>

        {favorites.length > 0 && (
          <div className="mt-3">
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--sidebar-text-muted)]">
              Starred
            </p>
            {favorites.map((fav) => (
              <button
                key={fav.id}
                onClick={() => {
                  if (fav.target_type === 'project' && fav.target_identifier) {
                    navigate(`/app/projects/${fav.target_identifier}/board`)
                  } else if (fav.target_type === 'issue' && fav.target_identifier) {
                    setActiveIssueId(fav.target_identifier)
                  }
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1 text-sm text-[var(--sidebar-text-muted)] transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]"
              >
                <span className="size-3.5 shrink-0 text-yellow-500">
                  {fav.target_type === 'project'
                    ? <FolderKanban size={13} />
                    : <FileText size={13} />}
                </span>
                <span className="truncate font-medium">{fav.target_name ?? fav.target_identifier ?? '—'}</span>
              </button>
            ))}
          </div>
        )}

        {projectLinks.length > 0 && (
          <div className="mt-3">
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--sidebar-text-muted)]">
              Team
            </p>
            {projectLinks.map((item) => (
              <SidebarNavLink key={item.to} {...item} />
            ))}
          </div>
        )}
      </nav>

      {/* Footer */}
      <div className="flex flex-col gap-0.5 border-t border-[var(--sidebar-border)] p-2">
        <button
          onClick={() => setShowInvite(true)}
          className="flex items-center gap-2 rounded-md px-2.5 py-1 text-sm text-[var(--sidebar-text-muted)] transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)]"
        >
          <UserPlus size={16} className="shrink-0" />
          + Invite
        </button>
        {canManageMembers && (
          <SidebarNavLink
            to="/app/members"
            icon={<Users size={16} />}
            label="Members"
          />
        )}
        <SidebarNavLink
          to="/app/settings"
          icon={<Settings size={16} />}
          label="Settings"
        />
      </div>

      {showInvite && <InviteModal onClose={() => setShowInvite(false)} />}
    </aside>
  )
}
