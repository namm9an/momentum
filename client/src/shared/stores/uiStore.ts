import { create } from 'zustand'

type BoardViewMode = 'kanban' | 'list'
type BoardDensity = 'comfortable' | 'compact'
export type BoardSwimlane = 'none' | 'assignee' | 'priority' | 'estimate' | 'due_date' | 'epic' | 'sprint'

function initDarkMode(): boolean {
  const stored = localStorage.getItem('momentum.darkMode')
  if (stored) {
    const isDark = stored === 'true'
    if (isDark) document.documentElement.classList.add('dark')
    else document.documentElement.classList.remove('dark')
    return isDark
  }
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  if (systemPrefersDark) {
    document.documentElement.classList.add('dark')
  } else {
    document.documentElement.classList.remove('dark')
  }
  return systemPrefersDark
}

function initSidebarOpen(): boolean {
  return localStorage.getItem('momentum.sidebarOpen') !== 'false'
}

function initDensity(): BoardDensity {
  return localStorage.getItem('momentum.boardDensity') === 'compact' ? 'compact' : 'comfortable'
}

function initRecentIssues(): string[] {
  try {
    const raw = localStorage.getItem('momentum.recentIssues')
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

interface UiState {
  darkMode: boolean
  sidebarOpen: boolean
  activeIssueId: string | null
  commandPaletteOpen: boolean
  boardViewMode: BoardViewMode
  boardDensity: BoardDensity
  boardSwimlane: BoardSwimlane
  notificationPanelOpen: boolean
  shortcutsModalOpen: boolean
  recentIssues: string[]
  globalCreateOpen: boolean
  setDarkMode: (dark: boolean) => void
  toggleDarkMode: () => void
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  setActiveIssueId: (id: string | null) => void
  setCommandPaletteOpen: (open: boolean) => void
  toggleCommandPalette: () => void
  setBoardViewMode: (mode: BoardViewMode) => void
  toggleBoardDensity: () => void
  setBoardSwimlane: (lane: BoardSwimlane) => void
  toggleNotificationPanel: () => void
  setShortcutsModalOpen: (open: boolean) => void
  toggleShortcutsModal: () => void
  setGlobalCreateOpen: (open: boolean) => void
}

export const useUiStore = create<UiState>((set) => ({
  darkMode: initDarkMode(),
  sidebarOpen: initSidebarOpen(),
  activeIssueId: null,
  commandPaletteOpen: false,
  boardViewMode: 'kanban',
  boardDensity: initDensity(),
  notificationPanelOpen: false,
  shortcutsModalOpen: false,
  recentIssues: initRecentIssues(),
  globalCreateOpen: false,
  setDarkMode: (dark) => {
    localStorage.setItem('momentum.darkMode', String(dark))
    if (dark) document.documentElement.classList.add('dark')
    else document.documentElement.classList.remove('dark')
    set({ darkMode: dark })
  },
  toggleDarkMode: () => set((s) => {
    const next = !s.darkMode
    localStorage.setItem('momentum.darkMode', String(next))
    if (next) document.documentElement.classList.add('dark')
    else document.documentElement.classList.remove('dark')
    return { darkMode: next }
  }),
  setSidebarOpen: (open) => {
    localStorage.setItem('momentum.sidebarOpen', String(open))
    set({ sidebarOpen: open })
  },
  toggleSidebar: () => set((s) => {
    localStorage.setItem('momentum.sidebarOpen', String(!s.sidebarOpen))
    return { sidebarOpen: !s.sidebarOpen }
  }),
  setActiveIssueId: (id) => set((s) => {
    if (!id) return { activeIssueId: null }
    const recents = [id, ...s.recentIssues.filter((r) => r !== id)].slice(0, 5)
    localStorage.setItem('momentum.recentIssues', JSON.stringify(recents))
    return { activeIssueId: id, recentIssues: recents }
  }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  toggleCommandPalette: () => set((s) => ({ commandPaletteOpen: !s.commandPaletteOpen })),
  boardSwimlane: 'none',
  setBoardViewMode: (mode) => set({ boardViewMode: mode }),
  setBoardSwimlane: (lane) => set({ boardSwimlane: lane }),
  toggleBoardDensity: () => set((s) => {
    const next: BoardDensity = s.boardDensity === 'compact' ? 'comfortable' : 'compact'
    localStorage.setItem('momentum.boardDensity', next)
    return { boardDensity: next }
  }),
  toggleNotificationPanel: () => set((s) => ({ notificationPanelOpen: !s.notificationPanelOpen })),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
  toggleShortcutsModal: () => set((s) => ({ shortcutsModalOpen: !s.shortcutsModalOpen })),
  setGlobalCreateOpen: (open) => set({ globalCreateOpen: open }),
}))
