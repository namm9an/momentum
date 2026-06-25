import { useState } from 'react'
import { Plus, Target } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useEpics } from '../hooks/useEpics'
import { EpicCard } from './EpicCard'
import { CreateEpicModal } from './CreateEpicModal'
import { EmptyState } from '@/shared/components/data/EmptyState'

export function EpicList() {
  const { key = '' } = useParams<{ key: string }>()
  const { data: epics = [], isLoading } = useEpics(key)
  const [showCreate, setShowCreate] = useState(false)
  const [view, setView] = useState<'active' | 'archive'>('active')

  const active = epics.filter(e => e.status !== 'done' && e.status !== 'cancelled')
  const archived = epics.filter(e => e.status === 'done' || e.status === 'cancelled')
  const displayed = view === 'active' ? active : archived

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[var(--text-muted)]">
        Loading epics...
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Target size={18} className="text-[var(--text-muted)]" />
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">Epics</h1>
            <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-xs text-[var(--text-muted)]">
              {displayed.length}
            </span>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] p-0.5">
            <button
              onClick={() => setView('active')}
              className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                view === 'active'
                  ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Epics
            </button>
            <button
              onClick={() => setView('archive')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                view === 'archive'
                  ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Archive
              {archived.length > 0 && (
                <span className="rounded-full bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                  {archived.length}
                </span>
              )}
            </button>
          </div>
        </div>
        {view === 'active' && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus size={14} />
            New Epic
          </button>
        )}
      </div>

      {view === 'active' && active.length === 0 && archived.length === 0 ? (
        <EmptyState
          icon={<Target size={24} />}
          title="No epics yet"
          description="Group related tasks into epics to track big features."
          illustration="epics"
          action={
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
            >
              <Plus size={14} />
              Create Epic
            </button>
          }
        />
      ) : view === 'active' && active.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
          <p className="text-sm text-[var(--text-muted)]">No active epics.</p>
          <button
            onClick={() => setView('archive')}
            className="text-xs text-[var(--accent)] hover:underline"
          >
            View Archive ({archived.length})
          </button>
        </div>
      ) : view === 'archive' && archived.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <p className="text-sm text-[var(--text-muted)]">No closed epics yet.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayed.map((epic, i) => (
            <EpicCard
              key={epic.id}
              epic={epic}
              projectKey={key}
              index={i}
              isClosed={view === 'archive'}
            />
          ))}
        </div>
      )}

      {showCreate && <CreateEpicModal projectKey={key} onClose={() => setShowCreate(false)} />}
    </div>
  )
}
