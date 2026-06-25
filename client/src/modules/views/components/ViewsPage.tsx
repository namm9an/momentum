import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Layers,
  Plus,
  Share2,
  Star,
  Trash2,
  MoreHorizontal,
  Pencil,
  Anchor,
  Rocket,
  Clock,
  Users,
  Bookmark,
  Hexagon,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useViews, useCreateView, useDeleteView, useUpdateView, useStarView, useUnstarView } from '../hooks/useViews'
import { CreateViewModal } from './CreateViewModal'
import { useWorkspaceStore } from '@/modules/workspace/stores/workspaceStore'
import type { CreateViewData, SavedView } from '../services/viewsApi'

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  anchor: Anchor,
  rocket: Rocket,
  clock: Clock,
  users: Users,
  bookmark: Bookmark,
}

function ViewIcon({ iconName, className, size = 16 }: { iconName?: string; className?: string; size?: number }) {
  const IconComponent = ICON_MAP[iconName || ''] || Bookmark
  return <IconComponent size={size} className={className} />
}

function ViewRow({
  view,
  onDelete,
  onEdit,
  onClick,
}: {
  view: SavedView
  onDelete: () => void
  onEdit: () => void
  onClick: () => void
}) {
  const [showMenu, setShowMenu] = useState(false)
  const [isFavorite, setIsFavorite] = useState(view.is_starred)
  const starView = useStarView()
  const unstarView = useUnstarView()

  useEffect(() => {
    setIsFavorite(view.is_starred)
  }, [view.is_starred])

  function handleStar(e: React.MouseEvent) {
    e.stopPropagation()
    const prev = isFavorite
    setIsFavorite(!prev)
    const mutation = prev ? unstarView : starView
    mutation.mutate(view.id, { onError: () => setIsFavorite(prev) })
  }

  return (
    <div
      className="group flex w-full items-center gap-2.5 border-b border-[var(--border)] bg-[var(--surface)] px-6 py-2.5 text-left transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
      onClick={onClick}
    >
      <span className="shrink-0 text-[var(--text-muted)]">
        <ViewIcon iconName={view.icon} size={14} />
      </span>
      <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
        {view.name}
      </span>
      <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
        {view.issue_count ?? 0}
      </span>
      {view.description && (
        <span className="text-[11px] text-[var(--text-muted)] truncate">
          — {view.description}
        </span>
      )}
      {view.is_shared && (
        <span className="flex items-center gap-1 rounded-full bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-400 font-medium shrink-0">
          <Share2 size={8} /> Shared
        </span>
      )}
      {view.created_by_name && (
        <span className="text-[11px] text-[var(--text-muted)] shrink-0">
          by {view.created_by_name}
        </span>
      )}
      <button
        onClick={handleStar}
        className={`shrink-0 p-1.5 rounded-md transition-all ${
          isFavorite
            ? 'text-yellow-400 hover:text-yellow-300'
            : 'opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-yellow-400'
        }`}
        aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
      >
        <Star size={13} fill={isFavorite ? 'currentColor' : 'none'} />
      </button>
      <div className="relative ml-auto shrink-0">
        <button
          onClick={(e) => {
            e.stopPropagation()
            setShowMenu(!showMenu)
          }}
          className="opacity-0 group-hover:opacity-100 p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] rounded-md transition-all"
        >
          <MoreHorizontal size={14} />
        </button>
        {showMenu && (
          <>
            <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); setShowMenu(false) }} />
            <div className="absolute right-0 top-full z-50 mt-1 w-36 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl py-1">
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setShowMenu(false)
                  onEdit()
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <Pencil size={12} /> Edit view
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setShowMenu(false)
                  onDelete()
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-400 hover:bg-[var(--surface-hover)]"
              >
                <Trash2 size={12} /> Delete view
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function ViewsPage() {
  const navigate = useNavigate()
  const { data: views = [], isLoading } = useViews()
  const createView = useCreateView()
  const updateView = useUpdateView()
  const deleteView = useDeleteView()
  const [showCreate, setShowCreate] = useState(false)
  const [editView, setEditView] = useState<SavedView | null>(null)
  const [activeTab, setActiveTab] = useState<'issues' | 'projects'>('issues')

  const currentWorkspace = useWorkspaceStore((s) => s.currentWorkspace)
  const workspaceName = currentWorkspace?.name || 'Workspace'

  async function handleCreate(data: CreateViewData) {
    try {
      await createView.mutateAsync(data)
      toast.success('View created')
      setShowCreate(false)
    } catch {
      toast.error('Failed to create view')
      throw new Error('create failed')
    }
  }

  async function handleUpdate(data: CreateViewData) {
    if (!editView) return
    try {
      await updateView.mutateAsync({ id: editView.id, data })
      toast.success('View updated')
      setEditView(null)
    } catch {
      toast.error('Failed to update view')
      throw new Error('update failed')
    }
  }

  function handleDelete(view: SavedView) {
    deleteView.mutate(view.id, {
      onSuccess: () => toast.success('View deleted'),
      onError: () => toast.error('Failed to delete view'),
    })
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <div className="size-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          Loading views...
        </div>
      </div>
    )
  }

  const myViews = views.filter((v) => !v.is_shared)
  const teamViews = views.filter((v) => v.is_shared && !!v.project_id)
  const workspaceViews = views.filter((v) => v.is_shared && !v.project_id)

  // Group team views by project
  const teamViewsByProject = teamViews.reduce<Record<string, { key: string; name: string; views: typeof teamViews }>>(
    (acc, v) => {
      const pid = v.project_id!
      if (!acc[pid]) acc[pid] = { key: v.project_key ?? pid, name: v.project_name ?? pid, views: [] }
      acc[pid].views.push(v)
      return acc
    },
    {},
  )

  return (
    <div className="w-full px-8 py-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">Views</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 transition-opacity shadow-sm"
        >
          <Plus size={13} /> New view
        </button>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex gap-1 border-b border-[var(--border)] pb-2.5">
        <button
          onClick={() => setActiveTab('issues')}
          className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === 'issues'
              ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Issues
        </button>
        <button
          onClick={() => setActiveTab('projects')}
          className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === 'projects'
              ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Projects
        </button>
      </div>

      {/* Name sort indicator */}
      {views.length > 0 && activeTab === 'issues' && (
        <div className="mb-4 px-4 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors w-fit">
          Name ⬇
        </div>
      )}

      {/* Views list */}
      {views.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-[var(--surface-hover)] mb-4">
            <Layers size={28} className="text-[var(--text-muted)]/30" />
          </div>
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No saved views yet
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-xs">
            Create a view to save filter combinations for quick access. Filter by status, priority,
            assignee, labels, and more.
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="mt-4 flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 transition-opacity"
          >
            <Plus size={13} /> Create your first view
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {activeTab === 'issues' && (
            <div className="space-y-6">
              {/* My Views */}
              {myViews.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 px-4 pb-3 text-xs font-semibold tracking-wide text-[var(--text-primary)] border-b border-[var(--border)]/30">
                    <Hexagon size={14} className="text-blue-500 fill-blue-500/10 shrink-0 animate-pulse" />
                    <span className="capitalize">{workspaceName} · Workspace</span>
                  </div>
                  <div className="mt-1">
                    {myViews.map((view) => (
                      <ViewRow
                        key={view.id}
                        view={view}
                        onClick={() => navigate(`/app/views/${view.id}`)}
                        onEdit={() => setEditView(view)}
                        onDelete={() => handleDelete(view)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Workspace-shared Views */}
              {workspaceViews.length > 0 && (
                <div>
                  <p className="px-4 pb-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border)]/30">
                    Shared Views
                  </p>
                  <div className="mt-1">
                    {workspaceViews.map((view) => (
                      <ViewRow
                        key={view.id}
                        view={view}
                        onClick={() => navigate(`/app/views/${view.id}`)}
                        onEdit={() => setEditView(view)}
                        onDelete={() => handleDelete(view)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'projects' && (
            Object.keys(teamViewsByProject).length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="flex size-16 items-center justify-center rounded-2xl bg-[var(--surface-hover)] mb-4">
                  <Users size={28} className="text-[var(--text-muted)]/30" />
                </div>
                <p className="text-sm font-medium text-[var(--text-primary)]">No team views yet</p>
                <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-xs">
                  Create a view with "Team" visibility to scope it to a specific project.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {Object.values(teamViewsByProject).map((group) => (
                  <div key={group.key}>
                    <div className="flex items-center gap-2 px-4 pb-3 text-xs font-semibold tracking-wide text-[var(--text-primary)] border-b border-[var(--border)]/30">
                      <Users size={13} className="text-indigo-400 shrink-0" />
                      <span>{group.name}</span>
                      <span className="text-[var(--text-muted)] font-normal">· {group.key}</span>
                    </div>
                    <div className="mt-1">
                      {group.views.map((view) => (
                        <ViewRow
                          key={view.id}
                          view={view}
                          onClick={() => navigate(`/app/views/${view.id}`)}
                          onEdit={() => setEditView(view)}
                          onDelete={() => handleDelete(view)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Create modal */}
      <CreateViewModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSubmit={handleCreate}
        isPending={createView.isPending}
      />

      {/* Edit modal */}
      {editView && (
        <CreateViewModal
          open={true}
          onClose={() => setEditView(null)}
          onSubmit={handleUpdate}
          isPending={updateView.isPending}
          initialData={{
            name: editView.name,
            description: editView.description,
            filters: editView.filters,
            is_shared: editView.is_shared,
            icon: editView.icon,
            project_id: editView.project_id ?? null,
          }}
        />
      )}
    </div>
  )
}
