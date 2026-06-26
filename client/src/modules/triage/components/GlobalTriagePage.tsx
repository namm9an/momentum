import { useEffect, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Inbox, CheckCircle2, ArrowDown } from 'lucide-react'
import { formatDistanceToNow, format, differenceInHours, parseISO } from 'date-fns'
import { issueApi } from '@/modules/issue/services/issueApi'
import { useUiStore } from '@/shared/stores/uiStore'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { Avatar } from '@/shared/components/ui/Avatar'
import { PriorityBadge } from '@/modules/issue/components/PriorityIcon'
import { IssuePriority } from '@/shared/types/enums'
import { cn } from '@/shared/lib/utils'
import type { Issue } from '@/shared/types/models'

interface TriageIssue extends Issue {
  projectKey: string
  projectName: string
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

function getProjectTheme(key: string) {
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = key.charCodeAt(i) + ((hash << 5) - hash)
  return PASTEL_THEMES[Math.abs(hash) % PASTEL_THEMES.length]
}

function smartDate(iso: string): string {
  const d = parseISO(iso)
  if (Math.abs(differenceInHours(new Date(), d)) < 24) return formatDistanceToNow(d, { addSuffix: true })
  return format(d, 'MMM d, yyyy')
}


export function GlobalTriagePage() {
  const { data: projects = [] } = useProjects()
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const [selectedIdx, setSelectedIdx] = useState(0)

  const results = useQueries({
    queries: projects.map((p) => ({
      queryKey: ['issues', p.key, 'triage-queue'],
      queryFn: () => issueApi.list(p.key, { triage_queue: true }),
      enabled: projects.length > 0,
    })),
  })

  const issues: TriageIssue[] = results.flatMap((r, i) =>
    (r.data ?? []).map((issue) => ({
      ...issue,
      projectKey: projects[i]?.key ?? '',
      projectName: projects[i]?.name ?? '',
    })),
  )

  const isLoading = results.some((r) => r.isLoading) && issues.length === 0

  useEffect(() => {
    if (issues.length > 0) setSelectedIdx((i) => Math.min(i, issues.length - 1))
  }, [issues.length])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (!issues.length) return
      const issue = issues[selectedIdx]
      if (!issue) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      switch (e.key) {
        case 'ArrowDown':
        case 'j':
          e.preventDefault()
          setSelectedIdx((i) => Math.min(i + 1, issues.length - 1))
          break
        case 'ArrowUp':
        case 'k':
          e.preventDefault()
          setSelectedIdx((i) => Math.max(i - 1, 0))
          break
        case ' ':
          e.preventDefault()
          setActiveIssueId(issue.identifier)
          break
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [issues, selectedIdx, setActiveIssueId])

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">

      {/* ── Page header ── */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2.5">
          <Inbox size={20} className="text-[var(--text-muted)]" />
          Triage
          {issues.length > 0 && (
            <span className="bg-[var(--surface-hover)] text-xs px-2.5 py-0.5 rounded-full font-medium text-[var(--text-muted)]">
              {issues.length} {issues.length === 1 ? 'task' : 'tasks'}
            </span>
          )}
        </h1>
        <p className="text-xs text-[var(--text-muted)]">↑↓ navigate &middot; Space open</p>
      </div>

      {/* ── Table ── */}
      <div className="overflow-x-auto w-full">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border)] text-[11px] font-semibold tracking-wider uppercase text-[var(--text-muted)] select-none">
              <th className="w-8 px-4 py-3 align-middle" />
              <th className="px-4 py-3 align-middle font-semibold">Task</th>
              <th className="px-4 py-3 align-middle font-semibold">Project</th>
              <th className="px-4 py-3 align-middle font-semibold">
                <div className="flex items-center gap-1">Priority <ArrowDown size={11} className="text-[var(--text-muted)]" /></div>
              </th>
              <th className="px-4 py-3 align-middle font-semibold">Submitted</th>
              <th className="px-4 py-3 align-middle font-semibold">Assignee</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              [1, 2, 3].map((i) => (
                <tr key={i} className="border-b border-[var(--border)] last:border-b-0 h-[72px]">
                  <td className="px-4 py-3 align-middle w-8">
                    <div className="h-3.5 w-3.5 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="space-y-1.5">
                      <div className="h-3 w-12 animate-pulse rounded bg-[var(--surface-hover)]" />
                      <div className="h-3 w-56 animate-pulse rounded bg-[var(--surface-hover)]" />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-5 w-12 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-3.5 w-3.5 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-3 w-20 animate-pulse rounded bg-[var(--surface-hover)]" />
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <div className="h-6 w-6 animate-pulse rounded-full bg-[var(--surface-hover)]" />
                  </td>
                </tr>
              ))
            ) : issues.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-20 text-center">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <CheckCircle2 size={36} className="text-emerald-500/40" />
                    <p className="text-sm font-semibold text-[var(--text-primary)]">Triage queue is empty</p>
                    <p className="text-xs text-[var(--text-muted)]">All caught up. No tasks need triage.</p>
                  </div>
                </td>
              </tr>
            ) : (
              issues.map((issue, idx) => {
                const theme = getProjectTheme(issue.projectKey)

                return (
                  <tr
                    key={issue.id}
                    onClick={() => { setSelectedIdx(idx); setActiveIssueId(issue.identifier) }}
                    className={cn(
                      'group border-b border-[var(--border)] last:border-b-0 transition-colors h-[72px] cursor-pointer',
                      idx === selectedIdx
                        ? 'bg-[var(--accent)]/5'
                        : 'hover:bg-[var(--surface-hover)]/30',
                    )}
                  >
                    {/* Col 1: Priority icon */}
                    <td className="w-8 px-4 py-3 align-middle">
                      <PriorityBadge priority={issue.priority as IssuePriority} />
                    </td>

                    {/* Col 2: Identifier + Title */}
                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col justify-center gap-0.5">
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">{issue.identifier}</span>
                        <span className="truncate max-w-[360px] text-sm font-medium text-[var(--text-primary)]">{issue.title}</span>
                      </div>
                    </td>

                    {/* Col 3: Project pill */}
                    <td className="px-4 py-3 align-middle">
                      <span className={cn('rounded-md border px-2 py-0.5 font-sans text-[11px] font-semibold', theme.bg, theme.border, theme.text)}>
                        {issue.projectKey}
                      </span>
                    </td>

                    {/* Col 5: Priority label */}
                    <td className="px-4 py-3 align-middle">
                      <span className="text-xs text-[var(--text-muted)] capitalize">{issue.priority}</span>
                    </td>

                    {/* Col 6: Date */}
                    <td className="px-4 py-3 align-middle">
                      <span className="text-xs text-[var(--text-muted)] font-medium">
                        {smartDate(issue.created_at)}
                      </span>
                    </td>

                    {/* Col 7: Assignee */}
                    <td className="px-4 py-3 align-middle">
                      {issue.assignee ? (
                        <Avatar
                          size="sm"
                          src={issue.assignee.avatar_url}
                          name={issue.assignee.full_name || issue.assignee.email}
                          className="h-7 w-7 rounded-full"
                        />
                      ) : (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-[var(--border)] text-[var(--text-muted)]" />
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
