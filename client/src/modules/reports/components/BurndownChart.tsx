import { useState, useCallback } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import type { BurndownPoint } from '../services/reportsApi'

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
  data: BurndownPoint[]
}

export function BurndownChart({ data }: Props) {
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set())

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleLegendClick = useCallback((payload: { dataKey?: any }) => {
    const key =
      typeof payload.dataKey === 'string' || typeof payload.dataKey === 'number'
        ? String(payload.dataKey)
        : ''
    if (!key) return
    setHiddenKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  if (!data.length) {
    return (
      <div className="flex h-[200px] items-center justify-center text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] opacity-40">
        No data
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <XAxis
          dataKey="date"
          tick={AXIS_STYLE}
          tickFormatter={(v: string) => v.slice(5)}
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
        <Legend
          wrapperStyle={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', cursor: 'pointer', paddingTop: 6 }}
          onClick={handleLegendClick}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter={(value: string, entry: { dataKey?: any }) => (
            <span style={{ opacity: hiddenKeys.has(String(entry.dataKey ?? '')) ? 0.3 : 1 }}>
              {value.toUpperCase()}
            </span>
          )}
        />
        <Line
          type="monotone"
          dataKey="remaining_points"
          name="Remaining"
          stroke="#6366f1"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3, strokeWidth: 0 }}
          hide={hiddenKeys.has('remaining_points')}
        />
        <Line
          type="monotone"
          dataKey="ideal_remaining"
          name="Ideal"
          stroke="var(--text-muted)"
          strokeWidth={1.5}
          strokeDasharray="4 4"
          dot={false}
          hide={hiddenKeys.has('ideal_remaining')}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
