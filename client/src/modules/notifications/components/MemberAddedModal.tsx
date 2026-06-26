import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { GlassModal } from './GlassModal'

function nameToHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360
  return h
}

function getInitials(name: string): string {
  return name.split(' ').slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase() || '?'
}

interface Props {
  projectName: string
  projectKey: string
  projectColor?: string
  addedBy: string
  onClose: () => void
  onDone: () => void
}

export function MemberAddedModal({ projectName, projectKey, addedBy, onClose, onDone }: Props) {
  const navigate = useNavigate()
  const [closing, setClosing] = useState(false)

  function close() {
    setClosing(true)
  }

  useEffect(() => {
    if (closing) {
      const t = setTimeout(() => onClose(), 140)
      return () => clearTimeout(t)
    }
  }, [closing, onClose])

  function handleGo() {
    onDone()
    navigate(`/app/projects/${projectKey}/board`)
  }

  const hue = nameToHue(addedBy)
  const initials = getInitials(addedBy)

  return (
    <GlassModal
      label="Team Access"
      closing={closing}
      onClose={close}
      footer={
        <>
          <button
            onClick={close}
            className="flex-1 rounded-xl border border-[var(--border)] bg-transparent px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:bg-black/4 hover:text-[var(--text-primary)] dark:hover:bg-white/5"
          >
            Later
          </button>
          <button
            onClick={handleGo}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-[12px] font-semibold text-white transition-all hover:bg-[var(--accent-hover)]"
          >
            Go to dashboard <ArrowRight size={13} />
          </button>
        </>
      }
    >
      {/* Hero row — identical structure to TeamRequestModal */}
      <div className="mb-4 flex items-center gap-3.5">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[14px] font-bold text-[var(--text-primary)] border border-[var(--border)] bg-black/4 dark:bg-white/6"
        >
          {projectName.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold leading-tight text-[var(--text-primary)]">
            You're in! 👋
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">You've been added to a team</p>
        </div>
      </div>

      {/* Added by row */}
      <div className="mb-3 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-black/3 dark:bg-white/3 px-4 py-3">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
          style={{ backgroundColor: `hsl(${hue}, 50%, 38%)` }}
        >
          {initials}
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Added by</p>
          <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{addedBy}</p>
        </div>
      </div>

      {/* Team row */}
      <div className="rounded-xl border border-[var(--border)] bg-black/3 dark:bg-white/3 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Team</p>
        <p className="mt-0.5 truncate text-[13px] font-semibold text-[var(--text-primary)]">{projectName}</p>
      </div>
    </GlassModal>
  )
}
