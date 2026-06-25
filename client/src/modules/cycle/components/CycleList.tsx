import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Plus, RefreshCw, Timer } from 'lucide-react'
import { useCycles } from '../hooks/useCycles'
import { CycleCard } from './CycleCard'
import { CreateCycleModal } from './CreateCycleModal'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'
import { MemberRole } from '@/shared/types/enums'
import { EmptyState } from '@/shared/components/data/EmptyState'

export function CycleList() {
  const { key = '' } = useParams<{ key: string }>()
  const { data: cycles = [], isLoading, isError, refetch } = useCycles(key)
  const [showCreate, setShowCreate] = useState(false)

  const active = cycles.filter((c) => c.status === 'active')
  const upcoming = cycles.filter((c) => c.status === 'upcoming')
  const completed = cycles.filter((c) => c.status === 'completed')

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw size={20} className="animate-spin text-[var(--text-muted)]" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3">
        <p className="text-sm text-[var(--text-muted)]">Failed to load sprints.</p>
        <button onClick={() => refetch()} className="text-sm text-[var(--accent)] hover:underline">
          Retry
        </button>
      </div>
    )
  }

  function Section({ title, items }: { title: string; items: typeof cycles }) {
    if (!items.length) return null
    return (
      <div>
        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {title}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c, i) => (
            <CycleCard key={c.id} cycle={c} projectKey={key} index={i} />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-6 py-3">
        <h1 className="text-sm font-semibold text-[var(--text-primary)]">Sprints</h1>
        <RoleGuard roles={[MemberRole.ADMIN, MemberRole.OWNER]}>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            <Plus size={14} />
            New sprint
          </button>
        </RoleGuard>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-10">
        {cycles.length === 0 ? (
          <EmptyState
            icon={<Timer size={24} />}
            title="No sprints yet"
            description="Create your first sprint to start planning work in timeboxed cycles."
            illustration="sprints"
            action={
              <RoleGuard roles={[MemberRole.ADMIN, MemberRole.OWNER]}>
                <button
                  onClick={() => setShowCreate(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                >
                  <Plus size={14} />
                  Create your first sprint
                </button>
              </RoleGuard>
            }
          />
        ) : (
          <>
            <Section title="Active" items={active} />
            <Section title="Upcoming" items={upcoming} />
            <Section title="Completed" items={completed} />
          </>
        )}
      </div>

      {showCreate && (
        <CreateCycleModal projectKey={key} onClose={() => setShowCreate(false)} />
      )}
    </div>
  )
}
