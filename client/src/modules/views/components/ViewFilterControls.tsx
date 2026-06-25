import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { FilterSpec } from '../services/viewsApi'

export type FilterOp = 'in' | 'is_empty' | 'is_not_empty'

export const STATUS_OPTIONS = [
  { value: 'backlog', label: 'Backlog', color: '#94a3b8' },
  { value: 'todo', label: 'Todo', color: '#f59e0b' },
  { value: 'in_progress', label: 'In Progress', color: '#3b82f6' },
  { value: 'done', label: 'Done', color: '#22c55e' },
  { value: 'cancelled', label: 'Stopped', color: '#f59e0b' },
]

export const PRIORITY_OPTIONS = [
  { value: 'urgent', label: 'Urgent', color: '#ef4444' },
  { value: 'high', label: 'High', color: '#f97316' },
  { value: 'medium', label: 'Medium', color: '#f59e0b' },
  { value: 'low', label: 'Low', color: '#3b82f6' },
  { value: 'none', label: 'No Priority', color: '#6b7280' },
]

export function MultiSelect({
  label,
  options,
  selected,
  onChange,
}: {
  label: string
  options: { value: string; label: string; color?: string }[]
  selected: string[]
  onChange: (values: string[]) => void
}) {
  const [open, setOpen] = useState(false)

  function toggle(val: string) {
    if (selected.includes(val)) onChange(selected.filter((v) => v !== val))
    else onChange([...selected, val])
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)]/50 transition-colors min-w-[120px]"
      >
        <span className="flex-1 text-left truncate">
          {selected.length === 0 ? label : `${label} (${selected.length})`}
        </span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-50 mt-1 w-52 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl py-1 max-h-56 overflow-y-auto">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggle(opt.value)}
                className="flex w-full items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-[var(--surface-hover)] transition-colors"
              >
                <span
                  className={`flex size-3.5 items-center justify-center rounded border text-[9px] font-bold transition-colors ${
                    selected.includes(opt.value)
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] text-transparent'
                  }`}
                >
                  ✓
                </span>
                {opt.color && (
                  <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: opt.color }} />
                )}
                <span className="text-[var(--text-primary)]">{opt.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function CompoundFilter({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: string; label: string; color?: string }[]
  value: FilterSpec | undefined
  onChange: (v: FilterSpec | undefined) => void
}) {
  const [open, setOpen] = useState(false)

  const op: FilterOp = Array.isArray(value)
    ? 'in'
    : (value as { op?: FilterOp } | undefined)?.op ?? 'in'
  const values: string[] = Array.isArray(value)
    ? (value as string[])
    : ((value as { op: 'in'; values?: string[] } | undefined)?.values ?? [])

  const buttonLabel = !value
    ? label
    : op === 'is_empty'
      ? `${label}: empty`
      : op === 'is_not_empty'
        ? `${label}: set`
        : values.length > 0
          ? `${label} (${values.length})`
          : label

  function selectOp(newOp: FilterOp) {
    if (newOp === 'in') onChange({ op: 'in', values })
    else onChange({ op: newOp } as FilterSpec)
  }

  function toggleValue(val: string) {
    const next = values.includes(val) ? values.filter((v) => v !== val) : [...values, val]
    onChange({ op: 'in', values: next })
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)]/50 transition-colors min-w-[120px]"
      >
        <span className="flex-1 text-left truncate">{buttonLabel}</span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-50 mt-1 w-56 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl py-1">
            <div className="flex items-center gap-1 px-3 py-2 border-b border-[var(--border)]">
              {(['in', 'is_empty', 'is_not_empty'] as FilterOp[]).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => selectOp(o)}
                  className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    op === o
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {{ in: 'Is any of', is_empty: 'Is empty', is_not_empty: 'Is set' }[o]}
                </button>
              ))}
            </div>

            {op === 'in' && (
              <div className="max-h-48 overflow-y-auto py-1">
                {options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleValue(opt.value)}
                    className="flex w-full items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <span
                      className={`flex size-3.5 items-center justify-center rounded border text-[9px] font-bold transition-colors ${
                        values.includes(opt.value)
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                    {opt.color && (
                      <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: opt.color }} />
                    )}
                    <span className="text-[var(--text-primary)]">{opt.label}</span>
                  </button>
                ))}
              </div>
            )}

            {value !== undefined && (
              <div className="border-t border-[var(--border)] pt-1">
                <button
                  type="button"
                  onClick={() => { onChange(undefined); setOpen(false) }}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-xs text-red-400 hover:bg-[var(--surface-hover)] transition-colors"
                >
                  Clear filter
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
