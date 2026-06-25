import { useState } from 'react'
import { Plus, Trash2, GripVertical } from 'lucide-react'
import { useWorkflowStates, useWorkflowStateMutations } from '../hooks/useWorkflowStates'
import type { WorkflowState } from '@/shared/types/models'
import { WorkflowStateType } from '@/shared/types/enums'
import { cn } from '@/shared/lib/utils'

const TYPE_OPTIONS: { value: WorkflowStateType; label: string }[] = [
  { value: WorkflowStateType.BACKLOG, label: 'Backlog' },
  { value: WorkflowStateType.UNSTARTED, label: 'Unstarted' },
  { value: WorkflowStateType.STARTED, label: 'Started' },
  { value: WorkflowStateType.COMPLETED, label: 'Completed' },
  { value: WorkflowStateType.CANCELLED, label: 'Stopped' },
]

interface StateRowProps {
  state: WorkflowState
  projectKey: string
  onDelete: (id: string) => void
}

function StateRow({ state, projectKey, onDelete }: StateRowProps) {
  const { update } = useWorkflowStateMutations(projectKey)
  const [name, setName] = useState(state.name)
  const [color, setColor] = useState(state.color)

  function handleBlur() {
    if (name === state.name && color === state.color) return
    update.mutate({ id: state.id, data: { name, color } })
  }

  return (
    <div className="flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
      <GripVertical size={14} className="text-[var(--text-muted)] cursor-grab shrink-0" />

      <input
        type="color"
        value={color}
        onChange={(e) => setColor(e.target.value)}
        onBlur={handleBlur}
        className="size-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
        title="State color"
      />

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={handleBlur}
        className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none"
      />

      <select
        defaultValue={state.type}
        onChange={(e) => update.mutate({ id: state.id, data: { type: e.target.value } })}
        className="bg-[var(--surface)] text-xs text-[var(--text-muted)] outline-none cursor-pointer"
      >
        {TYPE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>

      <button
        onClick={() => onDelete(state.id)}
        className="ml-1 rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-500"
        aria-label="Delete state"
      >
        <Trash2 size={13} />
      </button>
    </div>
  )
}

interface Props {
  projectKey: string
}

export function WorkflowSettings({ projectKey }: Props) {
  const { data: states = [], isLoading } = useWorkflowStates(projectKey)
  const { create, remove } = useWorkflowStateMutations(projectKey)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState('#6366f1')
  const [newType, setNewType] = useState<WorkflowStateType>(WorkflowStateType.UNSTARTED)
  const [adding, setAdding] = useState(false)

  function handleCreate() {
    const name = newName.trim()
    if (!name) return
    create.mutate(
      { name, color: newColor, type: newType },
      {
        onSuccess: () => {
          setNewName('')
          setNewColor('#6366f1')
          setNewType(WorkflowStateType.UNSTARTED)
          setAdding(false)
        },
      },
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">Workflow States</h3>
        <button
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <Plus size={13} />
          Add state
        </button>
      </div>

      {adding && (
        <div className="mb-3 flex items-center gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--surface)] px-3 py-2">
          <input
            type="color"
            value={newColor}
            onChange={(e) => setNewColor(e.target.value)}
            className="size-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
          />
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreate()
              if (e.key === 'Escape') setAdding(false)
            }}
            placeholder="State name..."
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as WorkflowStateType)}
            className="bg-[var(--surface)] text-xs text-[var(--text-muted)] outline-none cursor-pointer"
          >
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <button
            onClick={handleCreate}
            disabled={create.isPending || !newName.trim()}
            className={cn(
              'rounded px-2 py-1 text-xs font-medium transition-colors',
              'bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-40',
            )}
          >
            Save
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-md bg-[var(--surface-hover)]" />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {states.map((state) => (
            <StateRow
              key={state.id}
              state={state}
              projectKey={projectKey}
              onDelete={(id) => remove.mutate(id)}
            />
          ))}
          {states.length === 0 && (
            <p className="text-xs text-[var(--text-muted)]">No workflow states yet.</p>
          )}
        </div>
      )}
    </div>
  )
}
