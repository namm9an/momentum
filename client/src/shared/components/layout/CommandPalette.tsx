import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search, X, CircleUser, Layers, Map as MapIcon,
  Bookmark, Settings, Keyboard, Bell, Plus, FolderKanban,
  Inbox, Timer, Target, CornerDownLeft, History,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import { useKeyboardShortcut } from '@/shared/hooks/useKeyboardShortcut'
import { useDebounce } from '@/shared/hooks/useDebounce'
import { useProjectKey } from '@/shared/hooks/useProjectKey'
import { issueApi } from '@/modules/issue/services/issueApi'
import { useWorkspaceStore } from '@/modules/workspace/stores/workspaceStore'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { useCycles } from '@/modules/cycle/hooks/useCycles'
import { useEpics } from '@/modules/epic/hooks/useEpics'
import { useViews } from '@/modules/views'
import { PRIORITY_ICON } from '@/modules/issue/components/PriorityIcon'
import { STATUS_ICON } from '@/modules/issue/components/StatusBadge'
import { STATUS_LABELS } from '@/shared/lib/constants'
import type { Issue } from '@/shared/types/models'
import type { IssueStatus, IssuePriority } from '@/shared/types/enums'

type Section = 'recent' | 'navigate' | 'actions' | 'teams' | 'sprints' | 'epics' | 'views'

const SECTION_LABELS: Record<Section, string> = {
  recent: 'Recent',
  navigate: 'Navigate',
  actions: 'Actions',
  teams: 'Teams',
  sprints: 'Sprints',
  epics: 'Epics',
  views: 'Views',
}

const SECTION_ORDER: Section[] = ['recent', 'navigate', 'actions', 'teams', 'sprints', 'epics', 'views']

interface PaletteRow {
  id: string
  label: string
  sublabel?: string
  icon: React.ReactNode
  keywords: string
  section: Section
  perform: () => void
}

function matches(q: string, row: PaletteRow): boolean {
  return row.label.toLowerCase().includes(q) || row.keywords.toLowerCase().includes(q)
}

// Wrapper unmounts the palette when closed so each open starts with fresh state
export function CommandPalette() {
  const commandPaletteOpen = useUiStore((s) => s.commandPaletteOpen)
  if (!commandPaletteOpen) return null
  return <CommandPaletteInner />
}

function CommandPaletteInner() {
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const recentIssues = useUiStore((s) => s.recentIssues)
  const [query, setQuery] = useState('')
  const [rawIndex, setRawIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const projectKey = useProjectKey()
  const currentWorkspace = useWorkspaceStore((s) => s.currentWorkspace)

  const debouncedQuery = useDebounce(query, 250)

  const { data: projects = [] } = useProjects()
  const { data: cycles = [] } = useCycles(projectKey ?? '')
  const { data: epics = [] } = useEpics(projectKey ?? '')
  const { data: views = [] } = useViews()

  const { data, isFetching } = useQuery({
    queryKey: ['search', debouncedQuery, currentWorkspace?.slug],
    queryFn: () => issueApi.search(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
    staleTime: 30 * 1000,
  })

  const issues: Issue[] = data ?? []

  function close() {
    setCommandPaletteOpen(false)
  }

  const allRows = useMemo<PaletteRow[]>(() => {
    const { setShortcutsModalOpen, setGlobalCreateOpen, setActiveIssueId } =
      useUiStore.getState()
    const go = (to: string) => () => { navigate(to); close() }
    const rows: PaletteRow[] = []

    // Recently viewed tasks (empty-query state)
    recentIssues.forEach((identifier) => {
      rows.push({
        id: `recent-${identifier}`,
        label: identifier,
        icon: <History size={15} />,
        keywords: identifier,
        section: 'recent',
        perform: () => { setActiveIssueId(identifier); close() },
      })
    })

    rows.push(
      { id: 'nav-my-tasks', label: 'Go to Dashboard', sublabel: 'G M', icon: <CircleUser size={15} />, keywords: 'dashboard my tasks assigned mine overview', section: 'navigate', perform: go('/app/my-tasks') },
      { id: 'nav-teams', label: 'Go to Teams', sublabel: 'G T', icon: <Layers size={15} />, keywords: 'teams projects', section: 'navigate', perform: go('/app/projects') },
      { id: 'nav-roadmap', label: 'Go to Roadmap', sublabel: 'G R', icon: <MapIcon size={15} />, keywords: 'roadmap initiatives timeline', section: 'navigate', perform: go('/app/roadmap') },
      { id: 'nav-views', label: 'Go to Views', sublabel: 'G V', icon: <Bookmark size={15} />, keywords: 'views saved filters', section: 'navigate', perform: go('/app/views') },
      { id: 'nav-inbox', label: 'Go to Inbox', sublabel: 'G I', icon: <Inbox size={15} />, keywords: 'inbox notifications unread', section: 'navigate', perform: go('/app/notifications') },
      { id: 'nav-settings', label: 'Go to Settings', sublabel: 'G S', icon: <Settings size={15} />, keywords: 'settings preferences workspace', section: 'navigate', perform: go('/app/settings') },
    )

    if (projectKey) {
      rows.push(
        { id: 'nav-board', label: `Go to ${projectKey} board`, icon: <FolderKanban size={15} />, keywords: 'board kanban', section: 'navigate', perform: go(`/app/projects/${projectKey}/board`) },
      )
    }

    rows.push(
      { id: 'act-create', label: 'Create task', sublabel: 'C', icon: <Plus size={15} />, keywords: 'create new task issue add', section: 'actions', perform: () => { close(); setGlobalCreateOpen(true) } },
      { id: 'act-notifications', label: 'Open notification panel', icon: <Bell size={15} />, keywords: 'notifications panel unread', section: 'actions', perform: () => { close(); useUiStore.getState().toggleNotificationPanel() } },
      { id: 'act-shortcuts', label: 'Keyboard shortcuts', sublabel: '?', icon: <Keyboard size={15} />, keywords: 'keyboard shortcuts help keys hotkeys', section: 'actions', perform: () => { close(); setShortcutsModalOpen(true) } },
    )

    projects.forEach((p) => {
      rows.push({
        id: `team-${p.key}`,
        label: p.name,
        sublabel: p.key,
        icon: <span className="size-3 rounded-sm" style={{ backgroundColor: p.color || 'var(--accent)' }} />,
        keywords: `${p.key} team project`,
        section: 'teams',
        perform: go(`/app/projects/${p.key}/board`),
      })
    })

    if (projectKey) {
      cycles.forEach((c) => {
        rows.push({
          id: `sprint-${c.id}`,
          label: c.name,
          sublabel: c.status,
          icon: <Timer size={15} />,
          keywords: `sprint cycle ${c.status}`,
          section: 'sprints',
          perform: go(`/app/projects/${projectKey}/cycles/${c.id}`),
        })
      })
      epics.forEach((e) => {
        rows.push({
          id: `epic-${e.id}`,
          label: e.name,
          icon: <Target size={15} />,
          keywords: 'epic',
          section: 'epics',
          perform: go(`/app/projects/${projectKey}/epics/${e.id}`),
        })
      })
    }

    views.forEach((v) => {
      rows.push({
        id: `view-${v.id}`,
        label: v.name,
        sublabel: v.is_shared ? 'shared' : undefined,
        icon: <Bookmark size={15} />,
        keywords: 'view saved filter',
        section: 'views',
        perform: go('/app/views'),
      })
    })

    return rows
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, projectKey, projects, cycles, epics, views, recentIssues])

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      // Empty query: recents + navigation + actions only
      return allRows.filter((r) => r.section === 'recent' || r.section === 'navigate' || r.section === 'actions')
    }
    return allRows.filter((r) => r.section !== 'recent' && matches(q, r))
  }, [allRows, query])

  // Group rows by section, preserving SECTION_ORDER, while keeping a flat
  // index for keyboard navigation (issues from the server come after).
  const orderedRows = useMemo(
    () => SECTION_ORDER.flatMap((s) => filteredRows.filter((r) => r.section === s)),
    [filteredRows],
  )

  const totalCount = orderedRows.length + issues.length
  const selectedIndex = Math.min(rawIndex, Math.max(0, totalCount - 1))

  useEffect(() => {
    const item = listRef.current?.querySelector<HTMLElement>(`[data-palette-index="${selectedIndex}"]`)
    item?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  function openIssue(issue: Issue) {
    const key = issue.identifier.replace(/-\d+$/, '')
    navigate(`/app/projects/${key}/board`)
    useUiStore.getState().setActiveIssueId(issue.identifier)
    close()
  }

  function performSelected(index: number) {
    if (index < orderedRows.length) {
      orderedRows[index].perform()
    } else {
      const issue = issues[index - orderedRows.length]
      if (issue) openIssue(issue)
    }
  }

  useKeyboardShortcut('Escape', close, { enabled: true })

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setRawIndex(Math.min(selectedIndex + 1, totalCount - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setRawIndex(Math.max(selectedIndex - 1, 0))
    } else if (e.key === 'Enter' && totalCount > 0) {
      performSelected(selectedIndex)
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
        onClick={close}
      />

      {/* Modal */}
      <div className="fixed inset-x-0 top-[20vh] z-50 mx-auto w-full max-w-xl px-4">
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-2xl">
          {/* Input row */}
          <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
            <Search size={16} className="shrink-0 text-[var(--text-muted)]" />
            <input
              autoFocus
              value={query}
              onChange={(e) => { setQuery(e.target.value); setRawIndex(0) }}
              onKeyDown={handleKeyDown}
              placeholder="Type a command or search…"
              className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {isFetching && (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" />
            )}
            <button
              onClick={close}
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>

          {/* Results */}
          <div ref={listRef} className="max-h-80 overflow-y-auto py-1">
            {orderedRows.map((row, index) => {
              const header = index === 0 || orderedRows[index - 1].section !== row.section
                ? SECTION_LABELS[row.section]
                : null
              return (
                <div key={row.id}>
                  {header && (
                    <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {header}
                    </p>
                  )}
                  <button
                    data-palette-index={index}
                    onClick={row.perform}
                    onMouseMove={() => setRawIndex(index)}
                    className={cn(
                      'flex w-full items-center gap-3 px-4 py-2 text-left transition-colors',
                      index === selectedIndex ? 'bg-[var(--surface-hover)]' : '',
                    )}
                  >
                    <span className="flex w-4 shrink-0 items-center justify-center text-[var(--text-muted)]">{row.icon}</span>
                    <span className="flex-1 truncate text-sm text-[var(--text-primary)]">{row.label}</span>
                    {row.sublabel && (
                      <span className="shrink-0 font-mono text-[10px] uppercase text-[var(--text-muted)]">{row.sublabel}</span>
                    )}
                    {index === selectedIndex && (
                      <CornerDownLeft size={12} className="shrink-0 text-[var(--text-muted)]" />
                    )}
                  </button>
                </div>
              )
            })}

            {debouncedQuery.length >= 2 && (
              <>
                <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Tasks
                </p>
                {issues.length === 0 && !isFetching ? (
                  <p className="px-4 py-3 text-xs text-[var(--text-muted)]">
                    No tasks found for "{debouncedQuery}"
                  </p>
                ) : (
                  issues.map((issue, idx) => {
                    const index = orderedRows.length + idx
                    return (
                      <button
                        key={issue.id}
                        data-palette-index={index}
                        onClick={() => openIssue(issue)}
                        onMouseMove={() => setRawIndex(index)}
                        className={cn(
                          'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
                          index === selectedIndex ? 'bg-[var(--surface-hover)]' : '',
                        )}
                      >
                        <span className="shrink-0">{PRIORITY_ICON[issue.priority as IssuePriority]}</span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {issue.identifier}
                        </span>
                        <span className="flex-1 truncate text-sm text-[var(--text-primary)]">
                          {issue.title}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-[var(--text-muted)]">
                          {STATUS_ICON[issue.status as IssueStatus]}
                          {STATUS_LABELS[issue.status as IssueStatus]}
                        </span>
                      </button>
                    )
                  })
                )}
              </>
            )}

            {totalCount === 0 && debouncedQuery.length < 2 && (
              <p className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                No matching commands. Keep typing to search tasks.
              </p>
            )}
          </div>

          {/* Footer hint */}
          <div className="flex items-center gap-3 border-t border-[var(--border)] px-4 py-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono text-[10px]">↑↓</kbd> navigate
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono text-[10px]">↵</kbd> select
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono text-[10px]">Esc</kbd> close
            </span>
          </div>
        </div>
      </div>
    </>
  )
}
