import { useState, useRef, useEffect } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, X } from 'lucide-react'

const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC']
const DAYS = ['MON','TUE','WED','THU','FRI','SAT','SUN']

function parseLocal(dateStr: string): Date | null {
  if (!dateStr) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toISODate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

interface Props {
  value: string        // 'YYYY-MM-DD' or ''
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  /** When true, renders a borderless trigger (plain text + calendar icon) */
  borderless?: boolean
  /** Align the calendar popover to the right edge of the trigger instead of the left */
  popoverAlign?: 'left' | 'right'
}

export function DatePicker({ value, onChange, placeholder = 'Set due date', className = '', borderless = false, popoverAlign = 'left' }: Props) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const selected = parseLocal(value)
  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState(selected?.getFullYear() ?? today.getFullYear())
  const [viewMonth, setViewMonth] = useState(selected?.getMonth() ?? today.getMonth())
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    if (open) document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [open])

  function prevMonth() {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1) }
    else setViewMonth(m => m - 1)
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1) }
    else setViewMonth(m => m + 1)
  }

  function selectDay(day: number) {
    const d = new Date(viewYear, viewMonth, day)
    onChange(toISODate(d))
    setOpen(false)
  }

  function selectToday() {
    onChange(toISODate(today))
    setOpen(false)
  }

  function clear(e: React.MouseEvent) {
    e.stopPropagation()
    onChange('')
  }

  // Build calendar grid
  const firstDay = new Date(viewYear, viewMonth, 1)
  // Monday = 0 offset (MON-SUN week)
  const startOffset = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

  const cells: (number | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  // Pad to complete last row
  while (cells.length % 7 !== 0) cells.push(null)

  const displayLabel = selected
    ? selected.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : placeholder

  return (
    <div ref={ref} className={`relative ${className}`}>
      {/* Trigger */}
      <button
        type="button"
        onClick={() => {
          if (selected) {
            setViewYear(selected.getFullYear())
            setViewMonth(selected.getMonth())
          }
          setOpen(o => !o)
        }}
        className={
          borderless
            ? 'flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm text-left focus:outline-none transition-colors hover:bg-[var(--surface-hover)]'
            : 'flex min-h-[42px] w-full items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-left transition-colors hover:border-[var(--accent)]/60'
        }
      >
        {!borderless && (
          <CalendarDays size={13} className="shrink-0 text-[var(--text-muted)]" />
        )}
        <span className={`flex-1 ${selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
          {displayLabel}
        </span>
        {selected && (
          <button
            type="button"
            onClick={clear}
            className="ml-auto rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X size={11} />
          </button>
        )}
        {borderless && (
          <CalendarDays size={14} className="shrink-0 text-[var(--text-muted)]" />
        )}
      </button>

      {/* Calendar popover */}
      {open && (
        <div className={`absolute z-50 mt-1.5 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl ${popoverAlign === 'right' ? 'right-0' : 'left-0'}`}>
          {/* Month nav */}
          <div className="flex items-center justify-between px-5 pt-5 pb-3">
            <span className="text-base font-bold text-[var(--text-primary)]">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-white transition-opacity hover:opacity-80"
              >
                <ChevronLeft size={15} strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-white transition-opacity hover:opacity-80"
              >
                <ChevronRight size={15} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 px-3 pb-1">
            {DAYS.map(d => (
              <div
                key={d}
                className={`py-1 text-center text-[11px] font-semibold tracking-wide ${
                  d === 'SAT' || d === 'SUN' ? 'text-[var(--warning)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {d}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 px-3 pb-3">
            {cells.map((day, idx) => {
              if (day === null) return <div key={`e-${idx}`} />

              const thisDate = new Date(viewYear, viewMonth, day)
              thisDate.setHours(0, 0, 0, 0)
              const isToday = thisDate.getTime() === today.getTime()
              const isSelected = selected && thisDate.getTime() === selected.getTime()
              const colIndex = idx % 7 // 5=SAT, 6=SUN
              const isWeekend = colIndex === 5 || colIndex === 6

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium transition-colors
                    ${isSelected
                      ? 'bg-[var(--accent)] text-white'
                      : isToday
                      ? 'border-2 border-[var(--accent)] text-[var(--accent)]'
                      : isWeekend
                      ? 'text-[var(--warning)] hover:bg-[var(--surface-hover)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          {/* Footer */}
          <div className="border-t border-[var(--border)] px-4 py-3">
            <button
              type="button"
              onClick={selectToday}
              className="w-full rounded-lg border border-[var(--border)] py-1.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
