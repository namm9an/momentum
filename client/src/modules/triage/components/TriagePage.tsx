import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Inbox, ArrowLeft, CheckCircle2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { issueApi } from '@/modules/issue/services/issueApi'
import { useUiStore } from '@/shared/stores/uiStore'
import { cn } from '@/shared/lib/utils'
import type { Issue } from '@/shared/types/models'

export function TriagePage() {
  const { key } = useParams<{ key: string }>()
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const [selectedIdx, setSelectedIdx] = useState(0)

  const { data, isLoading } = useQuery({
    queryKey: ['issues', key, 'triage-queue'],
    queryFn: () => issueApi.list(key!, { triage_queue: true }),
    enabled: !!key,
  })

  const issues: Issue[] = data ?? []

  useEffect(() => {
    if (issues.length > 0) {
      setSelectedIdx((i) => Math.min(i, issues.length - 1))
    }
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

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[var(--text-muted)]">
        Loading triage queue...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-8">
      <div className="mb-6 flex items-center gap-3">
        <Link
          to={`/app/projects/${key}/board`}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="flex items-center gap-2">
          <Inbox size={18} className="text-[var(--text-muted)]" />
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Triage</h1>
          {issues.length > 0 && (
            <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
              {issues.length}
            </span>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
        {(
          [
            ['↑↓', 'navigate'],
            ['Space', 'open detail'],
          ] as [string, string][]
        ).map(([shortcut, label]) => (
          <div key={shortcut} className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <kbd className="rounded border border-[var(--border)] bg-[var(--surface-hover)] px-1.5 py-0.5 font-mono text-[11px]">
              {shortcut}
            </kbd>
            <span>{label}</span>
          </div>
        ))}
      </div>

      {issues.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <CheckCircle2 size={36} className="mb-3 text-emerald-500/50" />
          <p className="text-sm font-medium text-[var(--text-primary)]">Triage queue is empty</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">All caught up. No tasks need triage.</p>
        </div>
      ) : (
        <div className="space-y-px overflow-hidden rounded-xl border border-[var(--border)]">
          {issues.map((issue, idx) => (
            <div
              key={issue.id}
              onClick={() => { setSelectedIdx(idx); setActiveIssueId(issue.identifier) }}
              className={cn(
                'flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors border-l-2',
                idx === selectedIdx
                  ? 'bg-[var(--accent)]/10 border-l-[var(--accent)]'
                  : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)] border-l-transparent',
              )}
            >
              <span className="w-16 shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                {issue.identifier}
              </span>
              <span className="flex-1 line-clamp-1 text-sm text-[var(--text-primary)]">
                {issue.title}
              </span>
              {issue.assignee && (
                <span className="shrink-0 text-xs text-[var(--text-muted)]">
                  {issue.assignee.full_name || issue.assignee.email}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
