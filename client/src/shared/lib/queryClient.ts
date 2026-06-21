import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,       // 1 min
      gcTime: 10 * 60 * 1000,     // 10 min
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
})

export const queryKeys = {
  auth: {
    me: () => ['auth', 'me'] as const,
  },
  workspaces: {
    all: () => ['workspaces'] as const,
    detail: (slug: string) => ['workspaces', slug] as const,
    members: (slug: string) => ['workspaces', slug, 'members'] as const,
    pendingInvites: (slug: string) => ['workspaces', slug, 'pending-invites'] as const,
  },
  projects: {
    all: (workspaceSlug: string) => ['projects', workspaceSlug] as const,
    detail: (key: string) => ['projects', 'detail', key] as const,
  },
  issues: {
    all: (projectKey: string, filters?: unknown) =>
      ['issues', projectKey, filters] as const,
    mine: (slug: string, filters?: unknown) => ['issues', 'mine', slug, filters] as const,
    detail: (identifier: string) => ['issues', 'detail', identifier] as const,
    comments: (identifier: string) => ['issues', identifier, 'comments'] as const,
    activity: (identifier: string) => ['issues', identifier, 'activity'] as const,
  },
  notifications: {
    all: () => ['notifications'] as const,
  },
  dashboard: {
    stats: (workspaceSlug: string, projectKey?: string) =>
      ['dashboard', workspaceSlug, projectKey] as const,
  },
  cycles: {
    all: (projectKey: string) => ['cycles', projectKey] as const,
    active: (projectKey: string) => ['cycles', projectKey, 'active'] as const,
    detail: (cycleId: string) => ['cycles', 'detail', cycleId] as const,
  },
  search: {
    results: (q: string) => ['search', q] as const,
  },
  favorites: {
    all: () => ['favorites'] as const,
  },
  epics: {
    all: (projectKey: string) => ['epics', projectKey] as const,
    detail: (projectKey: string, id: string) => ['epics', projectKey, id] as const,
  },
  reports: {
    burndown: (projectKey: string, cycleId: string) => ['reports', 'burndown', projectKey, cycleId] as const,
    velocity: (projectKey: string) => ['reports', 'velocity', projectKey] as const,
    flow: (projectKey: string) => ['reports', 'flow', projectKey] as const,
  },
  timelogs: {
    byIssue: (id: string) => ['timelogs', id] as const,
  },
}
