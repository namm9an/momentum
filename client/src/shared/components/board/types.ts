import type React from 'react'

/**
 * Common column descriptor used by every board, regardless of whether the
 * columns come from the fixed IssueStatus enum (My Tasks) or per-project
 * WorkflowState objects (Teams board).
 */
export interface BoardColumnDef {
  id: string
  name: string
  color: string
  icon?: React.ReactNode
}
