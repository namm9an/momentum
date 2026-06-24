import { formatDistanceToNow, isToday, isYesterday, format } from 'date-fns'
import { cn } from '@/shared/lib/utils'
import { useUiStore } from '@/shared/stores/uiStore'
import type { Activity } from '@/shared/types/models'

// ─── Verb metadata ───────────────────────────────────────────────────────────

interface VerbMeta {
  dotColor: string
  dotBg: string
  label: (data: Record<string, unknown>) => string
}

const VERB_META: Record<string, VerbMeta> = {
  created: {
    dotColor: 'bg-green-500',
    dotBg: 'bg-green-500/10',
    label: () => 'created',
  },
  moved: {
    dotColor: 'bg-blue-500',
    dotBg: 'bg-blue-500/10',
    label: (d) => {
      const from = String(d.from_state_name ?? d.from ?? '').replace(/_/g, ' ')
      const to = String(d.state_name ?? d.to ?? '').replace(/_/g, ' ')
      const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s)
      const fromLabel = isUuid(from) ? '' : from
      const toLabel = isUuid(to) ? '' : to
      return fromLabel && toLabel ? `moved · ${fromLabel} → ${toLabel}` : toLabel ? `moved → ${toLabel}` : 'moved'
    },
  },
  assigned: {
    dotColor: 'bg-amber-400',
    dotBg: 'bg-amber-400/10',
    label: (d) => {
      if (d.to && d.from) return 'reassigned'
      if (d.to) return 'assigned'
      return 'unassigned'
    },
  },
  commented: {
    dotColor: 'bg-violet-500',
    dotBg: 'bg-violet-500/10',
    label: () => 'commented',
  },
  updated: {
    dotColor: 'bg-[var(--text-muted)]',
    dotBg: 'bg-[var(--surface-hover)]',
    label: () => 'updated',
  },
  deleted: {
    dotColor: 'bg-red-500',
    dotBg: 'bg-red-500/10',
    label: () => 'deleted',
  },
}

function getVerbMeta(verb: string): VerbMeta {
  return VERB_META[verb] ?? {
    dotColor: 'bg-[var(--text-muted)]',
    dotBg: 'bg-[var(--surface-hover)]',
    label: () => verb,
  }
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  'bg-indigo-500',
  'bg-violet-500',
  'bg-cyan-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-sky-500',
]

function getAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

function ActivityAvatar({ src, name }: { src?: string; name: string }) {
  const initial = name.charAt(0).toUpperCase()
  const colorClass = getAvatarColor(name)

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="h-6 w-6 rounded-full object-cover ring-1 ring-[var(--border)] shrink-0"
      />
    )
  }

  return (
    <div
      className={cn(
        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white',
        colorClass,
      )}
    >
      {initial}
    </div>
  )
}

// ─── Issue identifier extraction ─────────────────────────────────────────────

function extractIdentifier(data: Record<string, unknown>): string | null {
  const candidate = data.identifier ?? data.issue_identifier ?? data.issue
  if (typeof candidate === 'string' && /^[A-Z]+-\d+$/.test(candidate)) return candidate
  return null
}

// ─── Single row ───────────────────────────────────────────────────────────────

function ActivityRow({
  activity,
  isLast,
}: {
  activity: Activity
  isLast: boolean
}) {
  const setActiveIssueId = useUiStore((s) => s.setActiveIssueId)
  const actor = activity.actor
  const name = actor?.full_name || actor?.email || 'Someone'
  const meta = getVerbMeta(activity.verb)
  const verbLabel = meta.label(activity.data)
  const identifier = extractIdentifier(activity.data)

  const timeAgo = (() => {
    try {
      return formatDistanceToNow(new Date(activity.created_at), { addSuffix: false })
        .replace('about ', '')
        .replace(' minutes', 'm')
        .replace(' minute', 'm')
        .replace(' hours', 'h')
        .replace(' hour', 'h')
        .replace(' days', 'd')
        .replace(' day', 'd')
    } catch {
      return ''
    }
  })()

  return (
    <div className="flex gap-3">
      {/* Timeline column */}
      <div className="flex flex-col items-center">
        <ActivityAvatar src={actor?.avatar_url} name={name} />
        {!isLast && (
          <div className="mt-1 w-px flex-1 bg-[var(--border)]" style={{ minHeight: 20 }} />
        )}
      </div>

      {/* Content */}
      <div className={cn('min-w-0 flex-1', isLast ? 'pb-0' : 'pb-4')}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-[13px] leading-snug text-[var(--text-primary)]">
            <span className="font-semibold">{name}</span>{' '}
            <span className="text-[var(--text-muted)]">{verbLabel}</span>
            {identifier && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => setActiveIssueId(identifier)}
                  className="inline-flex items-center rounded bg-[var(--accent)]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent)] transition-colors hover:bg-[var(--accent)] hover:text-white focus:outline-none"
                >
                  {identifier}
                </button>
              </>
            )}
          </p>
          <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
            {timeAgo}
          </span>
        </div>

        {/* Verb pill */}
        <div className="mt-1 flex items-center gap-1.5">
          <div className={cn('h-1.5 w-1.5 rounded-full', meta.dotColor)} />
          <span className="text-[11px] text-[var(--text-muted)] capitalize">{activity.verb}</span>
        </div>
      </div>
    </div>
  )
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function ActivitySkeleton() {
  return (
    <div className="space-y-0">
      {[1, 2, 3, 4, 5, 6].map((i, idx, arr) => (
        <div key={i} className="flex gap-3">
          <div className="flex flex-col items-center">
            <div className="h-6 w-6 shrink-0 animate-pulse rounded-full bg-[var(--surface-hover)]" />
            {idx < arr.length - 1 && (
              <div className="mt-1 w-px flex-1 bg-[var(--border)]" style={{ minHeight: 20 }} />
            )}
          </div>
          <div className={cn('flex-1 space-y-1.5 pt-0.5', idx < arr.length - 1 ? 'pb-4' : 'pb-0')}>
            <div
              className="h-3 animate-pulse rounded bg-[var(--surface-hover)]"
              style={{ width: `${48 + (i * 13) % 32}%` }}
            />
            <div className="h-2.5 w-12 animate-pulse rounded bg-[var(--surface-hover)]" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Date separator helpers ───────────────────────────────────────────────────

function getDayKey(dateStr: string): string {
  try {
    return format(new Date(dateStr), 'yyyy-MM-dd')
  } catch {
    return dateStr
  }
}

function getDayLabel(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    if (isToday(d)) return 'Today'
    if (isYesterday(d)) return 'Yesterday'
    return format(d, 'MMMM d, yyyy')
  } catch {
    return dateStr
  }
}

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 py-2">
      <div className="flex-1 border-t border-[var(--border)]" />
      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </span>
      <div className="flex-1 border-t border-[var(--border)]" />
    </div>
  )
}

// ─── Public component ─────────────────────────────────────────────────────────

interface ActivityFeedProps {
  activities: Activity[] | undefined
  isLoading?: boolean
}

export function ActivityFeed({ activities, isLoading }: ActivityFeedProps) {
  if (isLoading) return <ActivitySkeleton />

  if (!activities?.length) {
    return (
      <p className="py-8 text-center text-sm text-[var(--text-muted)]">No recent activity.</p>
    )
  }

  const collapsed: Activity[] = []
  activities.forEach((curr) => {
    if (collapsed.length === 0) {
      collapsed.push(curr)
      return
    }
    const prev = collapsed[collapsed.length - 1]
    const sameActor = prev.actor?.id === curr.actor?.id
    const sameVerb = prev.verb === curr.verb
    const prevIdent = extractIdentifier(prev.data)
    const currIdent = extractIdentifier(curr.data)
    const sameIssue = prevIdent && currIdent && prevIdent === currIdent

    if (sameActor && sameVerb && sameIssue) return
    collapsed.push(curr)
  })

  const visible = collapsed.slice(0, 8)

  // Build rendered list with date separators injected between day groups
  const rendered: React.ReactNode[] = []
  let lastDayKey: string | null = null

  visible.forEach((activity, idx) => {
    const dayKey = getDayKey(activity.created_at)
    if (dayKey !== lastDayKey) {
      rendered.push(
        <DateSeparator key={`sep-${dayKey}`} label={getDayLabel(activity.created_at)} />
      )
      lastDayKey = dayKey
    }
    rendered.push(
      <ActivityRow
        key={activity.id}
        activity={activity}
        isLast={idx === visible.length - 1}
      />
    )
  })

  return <div>{rendered}</div>
}
