import {
  Circle, CircleDot, Timer, CheckCircle2, XCircle, Eye,
  AlertCircle, ArrowUp, ArrowDown, Minus, MoreHorizontal,
} from 'lucide-react'
import { IssueStatus, IssuePriority } from '@/shared/types/enums'

// ── Layout constants (shared by every board so columns stay pixel-aligned) ──────
export const COL_W = 300
export const COL_GAP = 16
export const BOARD_PX = 24

export function computeBoardWidth(n: number): number {
  return n * COL_W + (n - 1) * COL_GAP + BOARD_PX * 2
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

// ── Status config (fixed IssueStatus enum — used by the cross-project My Tasks board) ──
export const STATUS_COLUMNS = [
  IssueStatus.BACKLOG,
  IssueStatus.TODO,
  IssueStatus.IN_PROGRESS,
  IssueStatus.IN_REVIEW,
  IssueStatus.DONE,
  IssueStatus.CANCELLED,
]

export const STATUS_LABEL: Record<string, string> = {
  backlog:     'Backlog',
  todo:        'Todo',
  in_progress: 'In Progress',
  in_review:   'In Review',
  done:        'Done',
  cancelled:   'Stopped',
}

export const STATUS_COLOR: Record<string, string> = {
  backlog:     '#6b7280',
  todo:        '#94a3b8',
  in_progress: '#f59e0b',
  in_review:   '#a855f7',
  done:        '#10b981',
  cancelled:   '#ef4444',
}

export const STATUS_ICON: Record<string, React.ReactNode> = {
  backlog:     <Circle size={12} />,
  todo:        <CircleDot size={12} />,
  in_progress: <Timer size={12} />,
  in_review:   <Eye size={12} />,
  done:        <CheckCircle2 size={12} />,
  cancelled:   <XCircle size={12} />,
}

// ── Priority config ─────────────────────────────────────────────────────────────
export const PRIORITY_COLOR: Record<string, string> = {
  urgent: '#ef4444', high: '#f97316', medium: '#eab308', low: '#3b82f6', none: 'transparent',
}

export const PRIORITY_ICON: Record<string, React.ReactNode> = {
  urgent: <AlertCircle size={11} className="text-red-500" />,
  high:   <ArrowUp size={11} className="text-orange-400" />,
  medium: <Minus size={11} className="text-yellow-400" />,
  low:    <ArrowDown size={11} className="text-blue-400" />,
  none:   <MoreHorizontal size={11} className="text-[var(--text-muted)]" />,
}

export const PRIORITY_ORDER = [
  IssuePriority.URGENT, IssuePriority.HIGH, IssuePriority.MEDIUM, IssuePriority.LOW, IssuePriority.NONE,
]

export const PRIORITY_LABEL: Record<string, string> = {
  urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low', none: 'No Priority',
}
