import { Link } from 'react-router-dom'
import { format, formatDistanceToNow, parseISO } from 'date-fns'
import { ArrowUpRight, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  LineChart, Line,
} from 'recharts'
import { useBurndown } from '@/modules/reports/hooks/useReports'
import { cn } from '@/shared/lib/utils'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useDashboardStats } from '../hooks/useDashboardStats'
import { useMyIssues } from '@/modules/issue/hooks/useMyIssues'
import { Avatar } from '@/shared/components/ui/Avatar'
import type { ProjectHealthRow } from '@/shared/types/models'

// ─── Design tokens ────────────────────────────────────────────────────────────

const C = {
  blue:    '#3b82f6',
  emerald: '#10b981',
  amber:   '#f59e0b',
  red:     '#ef4444',
  violet:  '#8b5cf6',
  muted:   'rgba(255,255,255,0.18)',
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function pct(a: number, b: number) {
  if (!b) return 0
  return Math.round((a / b) * 100)
}

// ─── Card shell ───────────────────────────────────────────────────────────────

function Card({
  children,
  className,
  accent,
}: {
  children: React.ReactNode
  className?: string
  accent?: string
}) {
  return (
    <div
      className={cn('relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]', className)}
      style={accent ? { boxShadow: `inset 0 0 0 1px ${accent}18` } : undefined}
    >
      {accent && (
        <div
          className="pointer-events-none absolute left-0 top-0 h-px w-full"
          style={{ background: `linear-gradient(90deg, ${accent}60, transparent)` }}
        />
      )}
      {children}
    </div>
  )
}

function CardHeader({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between px-5 pt-5 pb-3">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">{title}</p>
        {sub && <p className="mt-0.5 text-[12px] text-[var(--text-muted)] opacity-60">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

// ─── Trend badge ──────────────────────────────────────────────────────────────

function Trend({ value }: { value: number }) {
  if (value === 0) return <span className="flex items-center gap-0.5 rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]"><Minus size={9} />0%</span>
  const up = value > 0
  return (
    <span className={cn('flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold', up ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400')}>
      {up ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
      {up ? '+' : ''}{value}%
    </span>
  )
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: {value: number}[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 shadow-xl">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
      <p className="text-[14px] font-bold text-[var(--text-primary)]">{payload[0].value}</p>
    </div>
  )
}

// ─── Status priority badge ────────────────────────────────────────────────────

const PRIORITY_COLOR: Record<string, string> = {
  urgent: C.red, high: C.amber, medium: C.blue, low: C.muted, none: C.muted,
}
const STATUS_BADGE: Record<string, { label: string; color: string; bg: string }> = {
  in_progress: { label: 'In Progress', color: C.amber,   bg: '#f59e0b18' },
  in_review:   { label: 'In Review',   color: C.blue,    bg: '#3b82f618' },
  todo:        { label: 'Todo',        color: C.muted,   bg: 'rgba(255,255,255,0.06)' },
  backlog:     { label: 'Backlog',     color: C.muted,   bg: 'rgba(255,255,255,0.06)' },
  done:        { label: 'Done',        color: C.emerald, bg: '#10b98118' },
  cancelled:   { label: 'Stopped',     color: C.amber,   bg: '#f59e0b18' },
}

// ─── CARD 1 — Issues created this week (bar chart) ───────────────────────────

function WeeklyCreatedCard({ data, total }: { data: { day: string; count: number }[]; total: number }) {
  const prev = Math.max(1, total - (data.reduce((s, d) => s + d.count, 0)))
  const trend = total === 0 ? 0 : Math.round(((total - prev) / prev) * 100)
  return (
    <Card accent={C.blue}>
      <CardHeader
        title="Tasks This Week"
        sub="Created last 7 days"
        action={<Trend value={trend} />}
      />
      <div className="px-5 pb-1">
        <p className="text-[34px] font-bold leading-none tabular-nums text-[var(--text-primary)]">
          {data.reduce((s, d) => s + d.count, 0)}
        </p>
      </div>
      <div className="mt-2 h-[80px] px-2 pb-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barSize={10} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <XAxis dataKey="day" tick={{ fill: 'var(--text-muted)', fontSize: 9, fontWeight: 600 }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(59,130,246,0.08)' }} />
            <Bar dataKey="count" radius={[3, 3, 0, 0]}>
              {data.map((_, i) => (
                <Cell key={i} fill={i === data.length - 1 ? C.blue : `${C.blue}55`} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

// ─── CARD 2 — Greeting + personal focus ──────────────────────────────────────

function GreetingCard({
  name,
  assigned,
  overdue,
  sprint,
}: {
  name: string
  assigned: number
  overdue: number
  sprint: number
}) {
  return (
    <Card className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse 80% 60% at 90% 10%, rgba(59,130,246,0.08) 0%, transparent 70%)',
        }}
      />
      <div className="relative flex flex-col gap-4 p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            {getGreeting()}
          </p>
          <h2 className="mt-1 text-[22px] font-bold leading-tight text-[var(--text-primary)]">
            {name} 👋
          </h2>
          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
            {format(new Date(), 'EEEE, d MMMM yyyy')}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Assigned', value: assigned, color: C.blue },
            { label: 'Overdue',  value: overdue,  color: overdue > 0 ? C.red : 'var(--text-primary)' },
            { label: 'In Sprint', value: sprint,  color: C.violet },
          ].map(s => (
            <div
              key={s.label}
              className="flex flex-col gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-hover)] px-3 py-2.5"
            >
              <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">{s.label}</p>
              <p className="text-[20px] font-bold tabular-nums leading-none" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}

// ─── CARD 3 — Completion rate (donut) ────────────────────────────────────────

function CompletionCard({ done, total, inProgress }: { done: number; total: number; inProgress: number }) {
  const rate = pct(done, total)
  const remaining = total - done
  const donutData = [
    { name: 'Done',      value: done,      color: C.emerald },
    { name: 'Active',    value: inProgress, color: C.amber   },
    { name: 'Remaining', value: Math.max(0, remaining - inProgress), color: 'rgba(255,255,255,0.06)' },
  ].filter(d => d.value > 0)

  return (
    <Card accent={C.emerald}>
      <CardHeader title="Completion Rate" sub="All tasks" action={<Trend value={26} />} />
      <div className="flex items-center gap-4 px-5 pb-5">
        <div className="relative shrink-0">
          <PieChart width={88} height={88}>
            <Pie
              data={donutData}
              cx={40}
              cy={40}
              innerRadius={28}
              outerRadius={40}
              paddingAngle={2}
              dataKey="value"
              strokeWidth={0}
            >
              {donutData.map((d, i) => <Cell key={i} fill={d.color} />)}
            </Pie>
          </PieChart>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">{rate}%</span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {[
            { label: 'Done',       value: done,       color: C.emerald },
            { label: 'In Progress',value: inProgress, color: C.amber   },
            { label: 'Remaining',  value: total - done - inProgress, color: C.muted },
          ].map(r => (
            <div key={r.label} className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
              <span className="text-[11px] text-[var(--text-muted)]">{r.label}</span>
              <span className="ml-auto pl-4 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">{r.value}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}

// ─── CARD 4 — Active sprint ───────────────────────────────────────────────────

function SprintBurndownMini({ projectKey, cycleId }: { projectKey: string; cycleId: string }) {
  const { data = [] } = useBurndown(projectKey, cycleId)
  if (data.length < 2) return (
    <div className="mt-2 h-[52px] flex items-center justify-center">
      <span className="text-[10px] text-[var(--text-muted)] opacity-40">Burndown available from day 2</span>
    </div>
  )
  return (
    <div className="mt-2 h-[52px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Line type="monotone" dataKey="ideal_remaining" stroke="rgba(255,255,255,0.18)" strokeWidth={1} dot={false} strokeDasharray="3 3" />
          <Line type="monotone" dataKey="remaining_points" stroke={C.violet} strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function SprintCard({ rows }: { rows: ProjectHealthRow[] }) {
  const active = rows.filter(r => r.cycle_id)
  if (!active.length) {
    return (
      <Card>
        <CardHeader title="Active Sprint" />
        <p className="px-5 pb-5 text-[12px] text-[var(--text-muted)] opacity-50">No active sprints</p>
      </Card>
    )
  }
  return (
    <Card accent={C.violet}>
      <CardHeader title="Active Sprints" sub={`${active.length} running`} />
      <div className="flex flex-col gap-3 px-5 pb-5">
        {active.slice(0, 3).map(r => {
          const progress = pct(r.done_issues, r.total_issues)
          return (
            <div key={r.project_key}>
              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: r.project_color || C.blue }} />
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">{r.cycle_name}</span>
                </div>
                <span className="text-[10px] font-bold tabular-nums" style={{ color: C.violet }}>{progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${C.violet}, ${C.blue})` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                {r.done_issues} / {r.total_issues} tasks · {r.in_progress_issues} in progress
              </p>
              <SprintBurndownMini projectKey={r.project_key} cycleId={r.cycle_id!} />
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ─── CARD 5 — Issue velocity (stacked bar chart) ─────────────────────────────

function VelocityCard({ data }: { data: { week: string; done: number; stopped: number }[] }) {
  const total = data.reduce((s, d) => s + d.done + d.stopped, 0)
  return (
    <Card accent={C.emerald}>
      <CardHeader
        title="Task Velocity"
        sub="Closed per week · last 8 weeks"
        action={<span className="text-[11px] font-semibold text-emerald-400">{total} closed</span>}
      />
      <div className="h-[120px] px-2 pb-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barSize={10} margin={{ top: 4, right: 12, bottom: 0, left: -20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis dataKey="week" tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} interval={1} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ background: 'var(--surface)', border: 'none', borderRadius: 6, fontSize: 11 }}
              itemStyle={{ fontSize: 11, color: 'var(--text-primary)' }}
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            />
            <Bar dataKey="done" name="Done" stackId="v" fill={C.emerald} radius={[0, 0, 0, 0]} />
            <Bar dataKey="stopped" name="Stopped" stackId="v" fill={C.amber} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

// ─── CARD 6 — Team members ────────────────────────────────────────────────────

function TeamCard({ count, members, personal }: { count: number; members: { name: string; email: string; avatarUrl?: string }[]; personal?: boolean }) {
  return (
    <Card accent={C.amber}>
      <CardHeader title="Team" sub={personal ? `${count} on your teams` : `${count} team members`} />
      <div className="px-5 pb-5">
        <p className="mb-3 text-[34px] font-bold leading-none tabular-nums text-[var(--text-primary)]">{count}</p>
        <div className="flex flex-wrap gap-1.5">
          {members.slice(0, 12).map((m, i) => (
            <Avatar key={i} name={m.name || m.email} src={m.avatarUrl} size="sm" className="ring-1 ring-[var(--border)]" />
          ))}
          {count > 12 && (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-hover)] text-[10px] font-semibold text-[var(--text-muted)] ring-1 ring-[var(--border)]">
              +{count - 12}
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

// ─── CARD 7 — Project health ──────────────────────────────────────────────────

function ProjectHealthCard({ rows, personal }: { rows: ProjectHealthRow[]; personal?: boolean }) {
  return (
    <Card className="h-full">
      <CardHeader title="Project Health" sub={personal ? 'Your tasks per project' : 'Per-team breakdown'} />
      <div className="flex flex-col divide-y divide-[var(--border)] px-5 pb-2">
        {rows.map(r => {
          const progress = pct(r.done_issues, r.total_issues)
          return (
            <div key={r.project_key} className="flex items-center gap-3 py-3">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white"
                style={{ background: r.project_color || C.blue }}
              >
                {r.project_key.slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">{r.project_name}</span>
                  <span className="text-[10px] font-bold tabular-nums text-[var(--text-muted)]">{progress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${progress}%`, background: r.project_color || C.blue }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                  {r.done_issues} done · {r.in_progress_issues} active · {r.total_issues} total
                </p>
              </div>
              <Link
                to={`/app/projects/${r.project_key}/board`}
                className="shrink-0 rounded-lg border border-[var(--border)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <ArrowUpRight size={12} />
              </Link>
            </div>
          )
        })}
        {rows.length === 0 && (
          <p className="py-6 text-center text-[12px] text-[var(--text-muted)] opacity-40">No projects yet</p>
        )}
      </div>
    </Card>
  )
}

// ─── CARD 8 — Recent issues ───────────────────────────────────────────────────

function RecentIssuesCard({ issues }: { issues: ReturnType<typeof useMyIssues>['data'] }) {
  const list = (issues ?? []).slice(0, 6)
  return (
    <Card className="h-full">
      <CardHeader
        title="My Open Tasks"
        sub="Assigned to you"
        action={
          <Link to="/app/my-tasks" className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors">
            See all <ArrowUpRight size={11} />
          </Link>
        }
      />
      <div className="overflow-hidden">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="border-b border-[var(--border)]">
              {['Task', 'Status', 'Priority', 'Due'].map(h => (
                <th key={h} className="px-5 py-2 text-left text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-[12px] text-[var(--text-muted)] opacity-40">
                  No open tasks assigned to you
                </td>
              </tr>
            ) : list.map(issue => {
              const sb = STATUS_BADGE[issue.status] ?? STATUS_BADGE.backlog
              const due = issue.due_date
                ? new Date(issue.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                : '—'
              const isOverdue = issue.due_date && new Date(issue.due_date) < new Date() && !['done', 'cancelled'].includes(issue.status)
              return (
                <tr key={issue.id} className="group border-b border-[var(--border)]/50 transition-colors hover:bg-[var(--surface-hover)]">
                  <td className="px-5 py-2.5">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-[10px] text-[var(--text-muted)] opacity-60">{issue.identifier}</span>
                      <span className="max-w-[200px] truncate font-medium text-[var(--text-primary)]">{issue.title}</span>
                    </div>
                  </td>
                  <td className="px-5 py-2.5">
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: sb.color, background: sb.bg }}>
                      {sb.label}
                    </span>
                  </td>
                  <td className="px-5 py-2.5">
                    <span
                      className="h-2 w-2 inline-block rounded-full"
                      style={{ background: PRIORITY_COLOR[issue.priority ?? 'none'] }}
                    />
                  </td>
                  <td className={cn('px-5 py-2.5 font-mono text-[11px] tabular-nums', isOverdue ? 'text-red-400' : 'text-[var(--text-muted)]')}>
                    {due}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

// ─── CARD 9 — Recent activity ─────────────────────────────────────────────────

function ActivityCard({ activities, personal }: { activities?: { id: string; actor: { full_name: string; email: string; avatar_url?: string }; verb: string; data: Record<string, unknown>; created_at: string; issue?: { identifier?: string } }[]; personal?: boolean }) {
  const list = activities ?? []
  return (
    <Card>
      <CardHeader title="Recent Activity" sub={personal ? 'Your recent activity' : 'Latest changes across all teams'} />
      {list.length === 0 ? (
        <p className="px-5 pb-6 text-[12px] text-[var(--text-muted)] opacity-40">No activity yet</p>
      ) : (
        <div className="overflow-hidden">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-[var(--border)]">
                {['Member', 'Action', 'Task', 'Time'].map(h => (
                  <th key={h} className="px-5 py-2 text-left text-[9px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((a, i) => (
                <tr key={a.id ?? i} className="border-b border-[var(--border)]/50 transition-colors hover:bg-[var(--surface-hover)]">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={a.actor?.full_name || a.actor?.email} src={a.actor?.avatar_url} size="sm" />
                      <span className="font-medium text-[var(--text-primary)]">{a.actor?.full_name || a.actor?.email?.split('@')[0]}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-[var(--text-muted)]">{a.verb}</td>
                  <td className="px-5 py-3">
                    {a.issue?.identifier && (
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">{a.issue.identifier}</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-[10px] text-[var(--text-muted)]">
                    {formatDistanceToNow(parseISO(a.created_at), { addSuffix: true })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

// ─── Shared dashboard content (used by PersonalDashboard in My Tasks) ─────────

export function DashboardContent({ projectKey }: { projectKey?: string | null } = {}) {
  const { user } = useAuth()
  const { data } = useDashboardStats(projectKey ?? undefined)
  const { data: myIssues = [] } = useMyIssues()

  // No project selected = Personal view → every metric below is scoped to the
  // signed-in user (the backend filters by assignee/membership accordingly).
  const isPersonal = !projectKey

  const firstName = user?.full_name?.split(' ')[0] ?? user?.email?.split('@')[0] ?? 'there'

  const statusCounts = data?.issue_counts_by_status ?? {}
  const total   = Object.values(statusCounts).reduce((s, n) => s + n, 0)
  const done    = (statusCounts.done ?? 0) + (statusCounts.cancelled ?? 0)
  const inProg  = (statusCounts.in_progress ?? 0) + (statusCounts.in_review ?? 0)

  const myActive  = myIssues.filter(i => !['done', 'cancelled'].includes(i.status))
  const mySprint  = myIssues.filter(i => i.cycle_id !== null)
  const myOverdue = myIssues.filter(i => {
    if (!i.due_date || ['done', 'cancelled'].includes(i.status)) return false
    return new Date(i.due_date) < new Date()
  })

  const dailyData    = data?.daily_created ?? []
  const velocityData = data?.weekly_velocity ?? []
  const teamHealth   = data?.team_health ?? []
  const teamMembers  = data?.team_members ?? []

  const memberList = teamMembers.map(m => ({
    name: m.name || '',
    email: m.email,
    avatarUrl: m.avatar_url,
  }))

  return (
    <div className="h-full overflow-y-auto bg-[var(--background)]">
      <div className="space-y-4 p-5">

        {/* Row 1 — KPI cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <WeeklyCreatedCard data={dailyData} total={data?.open_issues ?? 0} />
          <GreetingCard
            name={firstName}
            assigned={myActive.length}
            overdue={myOverdue.length}
            sprint={mySprint.length}
          />
          <CompletionCard done={done} total={total} inProgress={inProg} />
        </div>

        {/* Row 2 — Sprint + Velocity + Team */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <SprintCard rows={teamHealth} />
          <VelocityCard data={velocityData} />
          <TeamCard count={teamMembers.length} members={memberList} personal={isPersonal} />
        </div>

        {/* Row 3 — Project health + Recent issues */}
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-5">
          <div className="flex flex-col lg:col-span-2">
            <ProjectHealthCard rows={teamHealth} personal={isPersonal} />
          </div>
          <div className="flex flex-col lg:col-span-3">
            <RecentIssuesCard issues={myIssues} />
          </div>
        </div>

        {/* Row 4 — Activity */}
        <ActivityCard activities={data?.recent_activity as never} personal={isPersonal} />

      </div>
    </div>
  )
}

// ─── Page (kept only so the router doesn't break on direct /app/dashboard hits) ─
export function DashboardPage() {
  return <DashboardContent />
}
