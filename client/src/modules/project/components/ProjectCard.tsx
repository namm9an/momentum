import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layers, ArrowRight, MoreHorizontal, Trash2, Settings2 } from 'lucide-react'
import type { Project } from '@/shared/types/models'
import { FavoriteButton } from '@/modules/favorites'
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu'
import { RoleGuard } from '@/shared/components/ui/RoleGuard'
import { MemberRole } from '@/shared/types/enums'
import { useDeleteProject } from '../hooks/useProjects'

interface Props {
  project: Project
  index?: number
}

const DEFAULT_COLOR = '#6366f1'

export function ProjectCard({ project, index }: Props) {
  const navigate = useNavigate()
  const color = project.color || DEFAULT_COLOR
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { mutate: deleteProject, isPending } = useDeleteProject()

  function handleDelete() {
    deleteProject(project.key)
  }

  return (
    <>
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-[var(--text-primary)]">Delete "{project.name}"?</h3>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              This will permanently delete all tasks, sprints, and data for this team. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={isPending}
                className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                {isPending ? 'Deleting…' : 'Delete team'}
              </button>
            </div>
          </div>
        </div>
      )}

    <div
      onClick={() => navigate(`/app/projects/${project.key}/board`)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && navigate(`/app/projects/${project.key}/board`)}
      className="group flex cursor-pointer flex-col gap-3 animate-in fade-in slide-in-from-bottom-1 duration-200 fill-mode-both rounded-xl border border-[var(--border)] border-l-[3px] bg-[var(--surface-raised)] p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-[var(--accent)]"
      style={{ borderLeftColor: project.color || 'var(--accent)', animationDelay: `${(index ?? 0) * 40}ms` }}
    >
      {/* Icon + key badge + star + menu */}
      <div className="flex items-start justify-between">
        <div
          className="flex size-10 items-center justify-center rounded-lg text-xl"
          style={{ backgroundColor: `${color}20`, color }}
        >
          {project.icon || <Layers size={20} />}
        </div>
        <div className="flex items-center gap-1">
          <FavoriteButton targetType="project" targetId={project.id} />
          <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-muted)]">
            {project.key}
          </span>
          {project.status && project.status !== 'active' && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
              project.status === 'planning'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
            }`}>
              {project.status}
            </span>
          )}
          <RoleGuard roles={[MemberRole.OWNER]}>
            <div onClick={(e) => e.stopPropagation()}>
              <DropdownMenu>
                <DropdownMenu.Trigger className="rounded p-1 opacity-0 transition-opacity hover:bg-[var(--surface-hover)] group-hover:opacity-100">
                  <MoreHorizontal size={14} className="text-[var(--text-muted)]" />
                </DropdownMenu.Trigger>
                <DropdownMenu.Content align="right">
                  <DropdownMenu.Item onClick={() => navigate(`/app/projects/${project.key}/settings`)}>
                    <Settings2 size={13} />
                    Settings
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator />
                  <DropdownMenu.Item destructive onClick={() => setConfirmDelete(true)}>
                    <Trash2 size={13} />
                    Delete team
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu>
            </div>
          </RoleGuard>
        </div>
      </div>

      {/* Name + description */}
      <div className="flex-1">
        <h3 className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
          {project.name}
        </h3>
        {project.description && (
          <p className="mt-0.5 line-clamp-2 text-sm text-[var(--text-muted)]">
            {project.description}
          </p>
        )}
      </div>

      {/* Footer: issue count + arrow */}
      <div className="flex items-center justify-between text-sm text-[var(--text-muted)]">
        <span>{project.issue_count} {project.issue_count === 1 ? 'task' : 'tasks'}</span>
        <ArrowRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity text-[var(--accent)]" />
      </div>
    </div>
    </>
  )
}
