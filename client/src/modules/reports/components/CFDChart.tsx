import { useMemo, useState, useCallback } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import type { FlowDataPoint } from '../services/reportsApi'

const STATE_COLORS = [
  '#6366f1',
  '#8b5cf6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
]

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
  data: FlowDataPoint[]
}

export function CFDChart({ data }: Props) {
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set())

  const { chartData, states } = useMemo(() => {
    if (!data.length) return { chartData: [], states: [] }
    const stateSet = new Set(data.map((d) => d.state_name))
    const statesArr = Array.from(stateSet)
    const dateSet = new Set(data.map((d) => d.date))
    const dates = Array.from(dateSet).sort()
    const chartDataArr = dates.map((date) => {
      const entry: Record<string, string | number> = { date: date.slice(5) }
      statesArr.forEach((state) => {
        const point = data.find((d) => d.date === date && d.state_name === state)
        entry[state] = point?.count ?? 0
      })
      return entry
    })
    return { chartData: chartDataArr, states: statesArr }
  }, [data])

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

  if (!chartData.length) {
    return (
      <div className="flex h-[200px] items-center justify-center text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] opacity-40">
        No data
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <XAxis
          dataKey="date"
          tick={AXIS_STYLE}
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
          formatter={(value: string) => (
            <span style={{ opacity: hiddenKeys.has(value) ? 0.3 : 1 }}>
              {value.toUpperCase()}
            </span>
          )}
        />
        {states.map((state, i) => (
          <Area
            key={state}
            type="monotone"
            dataKey={state}
            stackId="1"
            stroke={STATE_COLORS[i % STATE_COLORS.length]}
            fill={STATE_COLORS[i % STATE_COLORS.length]}
            fillOpacity={0.55}
            hide={hiddenKeys.has(state)}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  )
}
