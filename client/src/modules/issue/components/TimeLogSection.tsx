import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock, Plus, Trash2 } from 'lucide-react'
import { timelogApi, type CreateTimeLogData } from '../services/timelogApi'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import { cn } from '@/shared/lib/utils'
import { DatePicker } from '@/shared/components/ui/DatePicker'

interface Props {
  projectKey: string
  identifier: string
  estimateHours?: number | null
}

export function TimeLogSection({ projectKey, identifier, estimateHours }: Props) {
  const qc = useQueryClient()
  const user = useAuthStore(s => s.user)
  const [showForm, setShowForm] = useState(false)
  const [hours, setHours] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['timelogs', identifier],
    queryFn: () => timelogApi.list(projectKey, identifier),
  })

  const createMutation = useMutation({
    mutationFn: (data: CreateTimeLogData) => timelogApi.create(projectKey, identifier, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['timelogs', identifier] })
      setHours('')
      setNote('')
      setShowForm(false)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => timelogApi.delete(projectKey, identifier, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['timelogs', identifier] }),
  })

  const totalLogged = logs.reduce((sum, l) => sum + Number(l.hours), 0)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!hours || Number(hours) <= 0) return
    createMutation.mutate({ hours: Number(hours), logged_date: date, note })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">
          <Clock size={12} />
          Time Logged
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className={cn(
            'flex items-center gap-1 rounded px-1.5 py-0.5 text-xs transition-colors',
            'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
          )}
        >
          <Plus size={11} /> Log time
        </button>
      </div>

      {/* Summary bar */}
      {(totalLogged > 0 || estimateHours) && (
        <div className="text-xs text-[var(--text-muted)]">
          <span className="text-[var(--text-primary)] font-medium">{totalLogged}h</span> logged
          {estimateHours ? (
            <> · <span className="text-[var(--text-muted)]">{estimateHours}h estimated</span></>
          ) : null}
        </div>
      )}

      {/* Inline form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2"
        >
          <div className="flex gap-2">
            <div className="flex-1 space-y-1">
              <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wide">
                Hours
              </label>
              <input
                type="number"
                min="0.25"
                max="24"
                step="0.25"
                required
                value={hours}
                onChange={e => setHours(e.target.value)}
                placeholder="1.5"
                className="w-full rounded border border-[var(--border)] bg-transparent px-2 py-1 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex-1 space-y-1">
              <label className="text-[10px] text-[var(--text-muted)] uppercase tracking-wide">
                Date
              </label>
              <DatePicker value={date} onChange={setDate} placeholder="Pick date" />
            </div>
          </div>
          <input
            type="text"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Optional note..."
            className="w-full rounded border border-[var(--border)] bg-transparent px-2 py-1 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-3 py-1 rounded bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
            >
              {createMutation.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* Log list */}
      {isLoading ? (
        <div className="text-xs text-[var(--text-muted)]">Loading...</div>
      ) : (
        <div className="space-y-1">
          {logs.map(log => (
            <div
              key={log.id}
              className="group flex items-start justify-between rounded px-2 py-1.5 hover:bg-[var(--surface-hover)]"
            >
              <div className="min-w-0">
                <span className="text-xs font-medium text-[var(--text-primary)]">{log.hours}h</span>
                <span className="ml-1.5 text-xs text-[var(--text-muted)]">
                  {log.user_name || log.user_email} · {log.logged_date}
                </span>
                {log.note && (
                  <div className="text-xs text-[var(--text-muted)] truncate">{log.note}</div>
                )}
              </div>
              {log.user === user?.id && (
                <button
                  onClick={() => deleteMutation.mutate(log.id)}
                  className="shrink-0 ml-2 opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-red-400 transition-all"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
          {logs.length === 0 && !showForm && (
            <p className="text-xs text-[var(--text-muted)] py-1">No time logged yet.</p>
          )}
        </div>
      )}
    </div>
  )
}
