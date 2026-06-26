import { X } from 'lucide-react'

interface Props {
  label: string
  closing: boolean
  onClose: () => void
  children: React.ReactNode
  footer: React.ReactNode
}

export function GlassModal({ label, closing, onClose, children, footer }: Props) {
  return (
    <div
      className={`fixed inset-0 z-[999] flex items-center justify-center px-4 ${closing ? 'animate-modal-backdrop-out' : 'animate-modal-backdrop-in'}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* Backdrop with gradient orbs — gives blur something vibrant to work through */}
      <div className="absolute inset-0 bg-black/30 dark:bg-black/50" />
      {/* Top-right orb */}
      <div className="pointer-events-none absolute right-[15%] top-[10%] h-72 w-72 rounded-full bg-indigo-500/30 dark:bg-indigo-500/40 blur-3xl" />
      {/* Bottom-left orb */}
      <div className="pointer-events-none absolute bottom-[10%] left-[15%] h-56 w-56 rounded-full bg-violet-400/20 dark:bg-violet-500/30 blur-3xl" />

      {/* Panel */}
      <div className={`glass-panel relative w-full max-w-[400px] overflow-hidden ${closing ? 'animate-modal-panel-out' : 'animate-modal-panel-in'}`}>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/6 dark:border-white/6 px-5 pb-3.5 pt-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            {label}
          </span>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-black/6 hover:text-[var(--text-primary)] dark:hover:bg-white/8"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-5">
          {children}
        </div>

        {/* Footer */}
        <div className="flex gap-2.5 px-5 pb-5">
          {footer}
        </div>
      </div>
    </div>
  )
}
