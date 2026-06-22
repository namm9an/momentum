import type { ReactNode } from 'react'

// Simple geometric SVG illustrations using var(--accent) at low opacity.
// Each is 80x80 viewBox so they scale naturally with the container.
const ILLUSTRATIONS = {
  tasks: (
    <svg
      width="80"
      height="80"
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Board columns */}
      <rect x="8" y="16" width="18" height="48" rx="4" fill="var(--accent)" fillOpacity="0.12" />
      <rect x="31" y="16" width="18" height="48" rx="4" fill="var(--accent)" fillOpacity="0.12" />
      <rect x="54" y="16" width="18" height="48" rx="4" fill="var(--accent)" fillOpacity="0.12" />
      {/* Cards in first column */}
      <rect x="12" y="22" width="10" height="7" rx="2" fill="var(--accent)" fillOpacity="0.35" />
      <rect x="12" y="33" width="10" height="7" rx="2" fill="var(--accent)" fillOpacity="0.25" />
      {/* Cards in second column */}
      <rect x="35" y="22" width="10" height="7" rx="2" fill="var(--accent)" fillOpacity="0.35" />
      {/* Card in third column */}
      <rect x="58" y="22" width="10" height="7" rx="2" fill="var(--accent)" fillOpacity="0.20" />
      <rect x="58" y="33" width="10" height="7" rx="2" fill="var(--accent)" fillOpacity="0.20" />
      <rect x="58" y="44" width="10" height="7" rx="2" fill="var(--accent)" fillOpacity="0.20" />
    </svg>
  ),
  sprints: (
    <svg
      width="80"
      height="80"
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Calendar base */}
      <rect x="10" y="18" width="60" height="48" rx="6" fill="var(--accent)" fillOpacity="0.10" />
      <rect x="10" y="18" width="60" height="16" rx="6" fill="var(--accent)" fillOpacity="0.22" />
      {/* Calendar binding bumps */}
      <rect x="24" y="12" width="6" height="12" rx="3" fill="var(--accent)" fillOpacity="0.40" />
      <rect x="50" y="12" width="6" height="12" rx="3" fill="var(--accent)" fillOpacity="0.40" />
      {/* Grid cells */}
      <rect x="18" y="42" width="8" height="6" rx="2" fill="var(--accent)" fillOpacity="0.28" />
      <rect x="30" y="42" width="8" height="6" rx="2" fill="var(--accent)" fillOpacity="0.28" />
      <rect x="42" y="42" width="8" height="6" rx="2" fill="var(--accent)" fillOpacity="0.20" />
      <rect x="54" y="42" width="8" height="6" rx="2" fill="var(--accent)" fillOpacity="0.20" />
      {/* Progress bar */}
      <rect x="18" y="54" width="44" height="5" rx="2.5" fill="var(--accent)" fillOpacity="0.12" />
      <rect x="18" y="54" width="22" height="5" rx="2.5" fill="var(--accent)" fillOpacity="0.45" />
    </svg>
  ),
  epics: (
    <svg
      width="80"
      height="80"
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Target rings */}
      <circle cx="40" cy="40" r="30" stroke="var(--accent)" strokeOpacity="0.15" strokeWidth="3" />
      <circle cx="40" cy="40" r="21" stroke="var(--accent)" strokeOpacity="0.25" strokeWidth="3" />
      <circle cx="40" cy="40" r="12" stroke="var(--accent)" strokeOpacity="0.40" strokeWidth="3" />
      {/* Bullseye */}
      <circle cx="40" cy="40" r="5" fill="var(--accent)" fillOpacity="0.55" />
      {/* Crosshair lines */}
      <line x1="40" y1="6" x2="40" y2="16" stroke="var(--accent)" strokeOpacity="0.30" strokeWidth="2" strokeLinecap="round" />
      <line x1="40" y1="64" x2="40" y2="74" stroke="var(--accent)" strokeOpacity="0.30" strokeWidth="2" strokeLinecap="round" />
      <line x1="6" y1="40" x2="16" y2="40" stroke="var(--accent)" strokeOpacity="0.30" strokeWidth="2" strokeLinecap="round" />
      <line x1="64" y1="40" x2="74" y2="40" stroke="var(--accent)" strokeOpacity="0.30" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
} as const

export type IllustrationType = keyof typeof ILLUSTRATIONS

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
  illustration?: IllustrationType
}

export function EmptyState({ icon, title, description, action, illustration }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      {illustration ? (
        <div className="mb-1">
          {ILLUSTRATIONS[illustration]}
        </div>
      ) : (
        <div className="flex size-14 items-center justify-center rounded-xl bg-[var(--surface-hover)] text-[var(--text-muted)]">
          {icon}
        </div>
      )}
      <h3 className="mt-4 font-semibold text-[var(--text-primary)]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-xs text-sm text-[var(--text-muted)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
