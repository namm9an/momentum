import { useState } from 'react'
import { Link2, X, Plus, AlertCircle } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/lib/api'
import type { IssueRelation } from '@/shared/types/models'
import { RelationType } from '@/shared/types/enums'
import { useUiStore } from '@/shared/stores/uiStore'
import { cn } from '@/shared/lib/utils'
import toast from 'react-hot-toast'

const RELATION_LABELS: Record<RelationType, string> = {
  [RelationType.BLOCKS]: 'Blocks',
  [RelationType.BLOCKED_BY]: 'Blocked by',
  [RelationType.DUPLICATES]: 'Duplicates',
  [RelationType.RELATES_TO]: 'Relates to',
}

const INVERSE: Record<RelationType, RelationType> = {
  [RelationType.BLOCKS]: RelationType.BLOCKED_BY,
  [RelationType.BLOCKED_BY]: RelationType.BLOCKS,
  [RelationType.DUPLICATES]: RelationType.DUPLICATES,
  [RelationType.RELATES_TO]: RelationType.RELATES_TO,
}

function effectiveType(rel: IssueRelation): RelationType {
  return rel.direction === 'incoming' ? INVERSE[rel.relation_type] : rel.relation_type
}

interface RelationGroup {
  type: RelationType
  relations: IssueRelation[]
}

function useIssueRelations(projectKey: string, identifier: string) {
  return useQuery({
    queryKey: ['issue-relations', projectKey, identifier],
    queryFn: async () => {
      const res = await apiClient.get<IssueRelation[]>(
        `/projects/${projectKey}/issues/${identifier}/relations/`,
      )
      return res.data
    },
    enabled: !!projectKey && !!identifier,
  })
}

function useAddRelation(projectKey: string, identifier: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data: { target_identifier: string; relation_type: RelationType }) => {
      const res = await apiClient.post<IssueRelation>(
        `/projects/${projectKey}/issues/${identifier}/relations/`,
        data,
      )
      return res.data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['issue-relations', projectKey, identifier] })
      toast.success('Relation added')
    },
    onError: () => toast.error('Failed to add relation'),
  })
}

function useRemoveRelation(projectKey: string, identifier: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (relationId: string) => {
      await apiClient.delete(
        `/projects/${projectKey}/issues/${identifier}/relations/${relationId}/`,
      )
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['issue-relations', projectKey, identifier] })
    },
    onError: () => toast.error('Failed to remove relation'),
  })
}

interface Props {
  projectKey: string
  identifier: string
}

export function IssueRelations({ projectKey, identifier }: Props) {
  const { data: relations = [] } = useIssueRelations(projectKey, identifier)
  const addRelation = useAddRelation(projectKey, identifier)
  const removeRelation = useRemoveRelation(projectKey, identifier)
  const { setActiveIssueId } = useUiStore()

  const [adding, setAdding] = useState(false)
  const [targetId, setTargetId] = useState('')
  const [relType, setRelType] = useState<RelationType>(RelationType.RELATES_TO)

  // Group by relation_type
  const groups: RelationGroup[] = Object.values(RelationType)
    .map((type) => ({
      type,
      relations: relations.filter((r) => effectiveType(r) === type),
    }))
    .filter((g) => g.relations.length > 0)

  function handleAdd() {
    const id = targetId.trim().toUpperCase()
    if (!id) return
    addRelation.mutate(
      { target_identifier: id, relation_type: relType },
      {
        onSuccess: () => {
          setTargetId('')
          setAdding(false)
        },
      },
    )
  }

  const hasBlockers = relations.some((r) => effectiveType(r) === RelationType.BLOCKED_BY)

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          <Link2 size={11} />
          Relations
          {hasBlockers && <AlertCircle size={11} className="text-amber-400" aria-label="Blocked" />}
        </p>
        <button
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <Plus size={11} />
          Add
        </button>
      </div>

      {adding && (
        <div className="mb-2 flex items-center gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--surface)] px-2 py-1.5">
          <select
            value={relType}
            onChange={(e) => setRelType(e.target.value as RelationType)}
            className="bg-transparent text-[11px] text-[var(--text-muted)] outline-none"
          >
            {Object.values(RelationType).map((t) => (
              <option key={t} value={t}>{RELATION_LABELS[t]}</option>
            ))}
          </select>
          <input
            autoFocus
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd()
              if (e.key === 'Escape') setAdding(false)
            }}
            placeholder="Task ID (e.g. PLT-42)"
            className="flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          <button
            onClick={handleAdd}
            disabled={addRelation.isPending || !targetId.trim()}
            className="rounded px-2 py-0.5 text-[11px] font-medium bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-40"
          >
            Add
          </button>
        </div>
      )}

      {groups.length === 0 && !adding && (
        <p className="text-xs text-[var(--text-muted)]">No relations.</p>
      )}

      {groups.map((group) => (
        <div key={group.type} className="mb-2">
          <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            {RELATION_LABELS[group.type]}
          </p>
          <div className="space-y-0.5">
            {group.relations.map((rel) => {
              const linked = rel.issue
              if (!linked) return null
              return (
                <div
                  key={rel.id}
                  className={cn(
                    'flex items-center gap-2 rounded-md px-2 py-1 group',
                    'hover:bg-[var(--surface-hover)]',
                    effectiveType(rel) === RelationType.BLOCKED_BY && 'bg-amber-500/5',
                  )}
                >
                  <button
                    onClick={() => setActiveIssueId(linked.identifier)}
                    className="flex flex-1 items-center gap-1.5 text-left"
                  >
                    <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                      {linked.identifier}
                    </span>
                    <span className="truncate text-xs text-[var(--text-primary)]">{linked.title}</span>
                  </button>
                  <button
                    onClick={() => removeRelation.mutate(rel.id)}
                    className="invisible group-hover:visible rounded p-0.5 text-[var(--text-muted)] hover:text-red-500"
                  >
                    <X size={11} />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
