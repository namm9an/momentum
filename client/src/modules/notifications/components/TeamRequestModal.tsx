import { useState, useRef, useEffect } from 'react'
import { UserPlus, ChevronDown, Loader2, CheckCircle2, Check } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useProjects } from '@/modules/project/hooks/useProjects'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { projectApi } from '@/modules/project/services/projectApi'
import { cn } from '@/shared/lib/utils'
import { GlassModal } from './GlassModal'

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return `${Math.floor(days / 7)}w ago`
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

function nameToHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
  return h
}

function getInitials(name: string): string {
  return name.split(' ').slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase() || '?'
}

function TeamDropdown({ projects, selectedKey, onSelect, disabled }: {
  projects: Array<{ key: string; name: string; color: string }>
  selectedKey: string
  onSelect: (key: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [])

  const selected = projects.find((p) => p.key === selectedKey)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className={cn(
          'flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-[13px] font-medium outline-none transition-colors',
          'border-[var(--border)] bg-black/3 dark:bg-white/4 text-[var(--text-primary)]',
          'hover:border-[var(--border-hover)]',
          open && 'border-[var(--accent)]/50',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <span className={selected ? 'text-[var(--text-primary)]' : 'text-[var(--text-placeholder)]'}>
          {selected ? selected.name : 'Select a team…'}
        </span>
        <ChevronDown size={14} className={cn('text-[var(--text-muted)] transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="glass-panel absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden !rounded-xl">
          {projects.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => { onSelect(p.key); setOpen(false) }}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[13px] text-[var(--text-primary)] transition-colors hover:bg-black/4 dark:hover:bg-white/5"
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: p.color || '#6366f1' }} />
              <span className="flex-1 text-left">{p.name}</span>
              {p.key === selectedKey && <Check size={13} className="text-[var(--accent)]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

interface Props {
  requesterName: string
  requesterEmail: string
  workspaceName: string
  requestedAt?: string
  onClose: () => void
  onDone: () => void
}

export function TeamRequestModal({ requesterName, requesterEmail, workspaceName, requestedAt, onClose, onDone }: Props) {
  const [selectedKey, setSelectedKey] = useState('')
  const [done, setDone] = useState(false)
  const [closing, setClosing] = useState(false)

  const { data: projects = [] } = useProjects()
  const { data: members = [] } = useMembers()

  function close() {
    setClosing(true)
    setTimeout(() => onClose(), 140)
  }

  const addMember = useMutation({
    mutationFn: () => {
      const member = members.find((m) => m.user.email === requesterEmail)
      if (!member) throw new Error('User not found in workspace')
      if (!selectedKey) throw new Error('No team selected')
      return projectApi.addMember(selectedKey, member.user.id, 'member')
    },
    onSuccess: () => {
      setDone(true)
      toast.success(`${requesterName || requesterEmail} added to team`)
      setTimeout(() => { onDone() }, 1200)
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to add member')
    },
  })

  const hue = nameToHue(requesterName || requesterEmail)
  const initials = getInitials(requesterName || requesterEmail)

  return (
    <GlassModal
      label="Team Request"
      closing={closing}
      onClose={close}
      footer={
        <>
          <button
            onClick={close}
            disabled={addMember.isPending}
            className="flex-1 rounded-xl border border-[var(--border)] bg-transparent px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:bg-black/4 hover:text-[var(--text-primary)] dark:hover:bg-white/5 disabled:opacity-40"
          >
            Dismiss
          </button>
          <button
            onClick={() => addMember.mutate()}
            disabled={!selectedKey || addMember.isPending || done}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[12px] font-semibold transition-all disabled:opacity-40',
              done
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]',
            )}
          >
            {addMember.isPending ? (
              <Loader2 size={13} className="animate-spin" />
            ) : done ? (
              <><CheckCircle2 size={13} /> Added</>
            ) : (
              <><UserPlus size={13} /> Add to team</>
            )}
          </button>
        </>
      }
    >
      {/* Hero row — identical structure to MemberAddedModal */}
      <div className="mb-4 flex items-center gap-3.5">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[14px] font-bold text-white"
          style={{ backgroundColor: `hsl(${hue}, 50%, 38%)` }}
        >
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold leading-tight text-[var(--text-primary)]">
            {requesterName || requesterEmail}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{requesterEmail}</p>
        </div>
      </div>

      {/* Info row */}
      <div className="mb-4 rounded-xl border border-[var(--border)] bg-black/3 dark:bg-white/3 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Workspace</p>
        <p className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">{workspaceName}</p>
      </div>

      {requestedAt && (
        <div className="mb-4 rounded-xl border border-[var(--border)] bg-black/3 dark:bg-white/3 px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Requested</p>
          <p className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)]">{formatDateTime(requestedAt)}</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{relativeTime(requestedAt)}</p>
        </div>
      )}

      {/* Dropdown */}
      <TeamDropdown
        projects={projects}
        selectedKey={selectedKey}
        onSelect={setSelectedKey}
        disabled={done || addMember.isPending}
      />
    </GlassModal>
  )
}
