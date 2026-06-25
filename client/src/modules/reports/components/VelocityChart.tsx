import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import type { VelocityPoint } from '../services/reportsApi'

const AXIS_STYLE = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: '0.1em',
  fill: 'var(--text-muted)',
}

const TOOLTIP_STYLE = {
  background: 'var(--surface)',
  border: 'none',
  borderRadius: 6,
  fontSize: 11,
  boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
  padding: '8px 12px',
}

const TOOLTIP_LABEL_STYLE = {
  color: 'var(--text-muted)',
  fontSize: 9,
  fontWeight: 700,
  textTransform: 'uppercase' as const,
  letterSpacing: '0.12em',
  marginBottom: 4,
}

interface Props {
  data: VelocityPoint[]
}

export function VelocityChart({ data }: Props) {
  if (!data.length) {
    return (
      <div className="flex h-[200px] items-center justify-center text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] opacity-40">
        No data
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <XAxis
          dataKey="cycle_name"
          tick={AXIS_STYLE}
          interval={0}
          tickFormatter={(v: string) => (v.length > 10 ? v.slice(0, 10) + '…' : v)}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={AXIS_STYLE}
          axisLine={false}
          tickLine={false}
          width={28}
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          labelStyle={TOOLTIP_LABEL_STYLE}
          itemStyle={{ fontSize: 11, color: 'var(--text-primary)' }}
        />
        <Bar
          dataKey="completed_issues"
          name="Done"
          stackId="v"
          fill="#10b981"
          radius={[0, 0, 0, 0]}
          maxBarSize={48}
        />
        <Bar
          dataKey="stopped_issues"
          name="Stopped"
          stackId="v"
          fill="#f59e0b"
          radius={[3, 3, 0, 0]}
          maxBarSize={48}
        />
        <Legend
          iconSize={8}
          iconType="circle"
          wrapperStyle={{ fontSize: 10, paddingTop: 4 }}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}
