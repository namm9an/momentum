import { useNavigate, Outlet, useLocation, useSearchParams, matchPath } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { LogOut, ChevronDown, Sun, Moon } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { BreadcrumbNav } from './BreadcrumbNav'
import { CommandPalette } from './CommandPalette'
import { ShortcutsModal } from './ShortcutsModal'
import { IssueDetailPanel } from '@/modules/issue/components/IssueDetailPanel'
import { CreateIssueModal } from '@/modules/issue/components/CreateIssueModal'
import { NotificationPanel } from '@/modules/notifications/components/NotificationPanel'
import { BulkActionBar } from '@/shared/components/ui/BulkActionBar'
import { useUiStore } from '@/shared/stores/uiStore'
import { useSelectionStore } from '@/shared/stores/selectionStore'
import { useKeyboardShortcut } from '@/shared/hooks/useKeyboardShortcut'
import { useProjectKey } from '@/shared/hooks/useProjectKey'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useWorkspaces, useCurrentWorkspace } from '@/modules/workspace/hooks/useWorkspace'
import { useMyRole } from '@/modules/workspace/hooks/useMyRole'
import { MemberRole } from '@/shared/types/enums'
import { Avatar } from '@/shared/components/ui/Avatar'
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu'

function ThemeToggleButton() {
  const { darkMode, toggleDarkMode } = useUiStore()
  return (
    <button
      onClick={toggleDarkMode}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors focus:outline-none"
      title={darkMode ? 'Switch to Day Mode' : 'Switch to Night Mode'}
    >
      {darkMode ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  )
}

function UserProfileButton() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const myRole = useMyRole()

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger>
        <button className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--surface-hover)]">
          <Avatar
            src={user?.avatar_url}
            name={user?.full_name || user?.email}
            size="sm"
            className="!h-6 !w-6 shrink-0"
          />
          <div className="hidden max-w-[120px] text-left sm:block">
            <p className="truncate text-xs font-medium text-[var(--text-primary)]">
              {user?.full_name || 'My Account'}
            </p>
          </div>
          <ChevronDown size={13} className="shrink-0 text-[var(--text-muted)]" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Content align="right" className="w-60">
        {/* User info */}
        <div className="flex items-center gap-3 px-3 py-3">
          <Avatar
            src={user?.avatar_url}
            name={user?.full_name || user?.email}
            size="lg"
            className="shrink-0"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {user?.full_name || 'My Account'}
            </p>
            <p className="truncate text-xs text-[var(--text-muted)]">{user?.email}</p>
            {myRole && (
              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                myRole === MemberRole.OWNER
                  ? 'bg-violet-500/15 text-violet-400'
                  : myRole === MemberRole.ADMIN
                    ? 'bg-blue-500/15 text-blue-400'
                    : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
              }`}>
                {myRole === MemberRole.OWNER ? 'Owner' : myRole === MemberRole.ADMIN ? 'Admin' : 'Member'}
              </span>
            )}
          </div>
        </div>
        <DropdownMenu.Separator />
        <DropdownMenu.Item destructive onClick={handleLogout}>
          <LogOut size={14} />
          Log out
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}

// Keeps the task panel in the URL (?task=PLN-42) so panels survive refresh
// and task links are shareable.
function TaskPanelUrlSync() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeIssueId = useUiStore((s) => s.activeIssueId)
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const hydrated = useRef(false)

  // On first mount, open the panel referenced by the URL
  useEffect(() => {
    if (hydrated.current) return
    hydrated.current = true
    const fromUrl = searchParams.get('task')
    if (fromUrl) setActiveIssueId(fromUrl)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Reflect panel open/close into the URL (external-system sync)
  useEffect(() => {
    if (!hydrated.current) return
    const current = searchParams.get('task')
    if (activeIssueId && current !== activeIssueId) {
      setSearchParams((prev) => { prev.set('task', activeIssueId); return prev }, { replace: true })
    } else if (!activeIssueId && current) {
      setSearchParams((prev) => { prev.delete('task'); return prev }, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIssueId])

  return null
}

// Workspace-wide create modal — `C` works on every page, defaulting to the
// current team when inside one.
function GlobalCreateTask() {
  const globalCreateOpen = useUiStore((s) => s.globalCreateOpen)
  const setGlobalCreateOpen = useUiStore((s) => s.setGlobalCreateOpen)
  const projectKey = useProjectKey()

  if (!globalCreateOpen) return null
  return (
    <CreateIssueModal
      projectKey={projectKey}
      onClose={() => setGlobalCreateOpen(false)}
    />
  )
}

const GOTO_ROUTES: Record<string, string> = {
  m: '/app/my-tasks',
  t: '/app/projects',
  r: '/app/roadmap',
  v: '/app/views',
  i: '/app/notifications',
  s: '/app/settings',
}

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
    (el as HTMLElement).isContentEditable
}

export function AppShell() {
  const { toggleSidebar, toggleCommandPalette, toggleShortcutsModal, setGlobalCreateOpen } = useUiStore()
  const { clear: clearSelection } = useSelectionStore()
  const location = useLocation()
  const navigate = useNavigate()

  useKeyboardShortcut('k', toggleCommandPalette, { meta: true })
  useKeyboardShortcut('\\', toggleSidebar, { meta: true })
  useKeyboardShortcut('?', toggleShortcutsModal)

  // Global C — boards register their own column-aware create, so skip there
  const onBoard = !!matchPath('/app/projects/:key/board', location.pathname)
  useKeyboardShortcut('c', () => setGlobalCreateOpen(true), { enabled: !onBoard })

  // "G then X" go-to chords (g d → dashboard, g m → my tasks, …)
  const gPending = useRef(false)
  useEffect(() => {
    let timer: number | undefined
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(document.activeElement)) return
      const k = e.key.toLowerCase()
      if (k === 'g') {
        gPending.current = true
        window.clearTimeout(timer)
        timer = window.setTimeout(() => { gPending.current = false }, 1500)
        return
      }
      if (!gPending.current) return
      gPending.current = false
      if (GOTO_ROUTES[k]) {
        e.preventDefault()
        e.stopPropagation()
        navigate(GOTO_ROUTES[k])
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      window.clearTimeout(timer)
    }
  }, [navigate])

  // Clear selection on route change
  useEffect(() => { clearSelection() }, [location.pathname, clearSelection])

  // Ensure workspace is selected before rendering any workspace-scoped routes.
  // useWorkspaces auto-selects the first workspace; persist middleware makes
  // currentWorkspace available immediately on refresh if previously saved.
  const { isPending: workspacePending } = useWorkspaces()
  const currentWorkspace = useCurrentWorkspace()
  // isPending is true until the first fetch resolves — guards against sending
  // API calls without X-Organization-Slug on fresh login (isLoading is false
  // on the very first render before the query starts, so it can't be used here)
  const workspaceReady = !!currentWorkspace || !workspacePending

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--background)]">
      <Sidebar />

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] pl-3 pr-3">
          <BreadcrumbNav />
          <div className="flex items-center gap-2">
            <ThemeToggleButton />
            <UserProfileButton />
          </div>
        </header>

        <main key={location.pathname} className="flex-1 overflow-auto animate-in fade-in duration-150">
          {workspaceReady ? <Outlet /> : (
            <div className="flex h-full items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" />
            </div>
          )}
        </main>
      </div>

      <TaskPanelUrlSync />
      <GlobalCreateTask />
      <IssueDetailPanel />
      <CommandPalette />
      <NotificationPanel />
      <BulkActionBar />
      <ShortcutsModal />
    </div>
  )
}
