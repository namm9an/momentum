import type { IssueStatus, IssuePriority, MemberRole, WorkflowStateType, RelationType } from './enums'

export interface User {
  id: string
  email: string
  full_name: string
  avatar_url: string
  created_at: string
}

export interface Workspace {
  id: string
  name: string
  slug: string
  logo_url: string
  created_at: string
}

export interface Membership {
  id: string
  user: User
  role: MemberRole
  created_at: string
  projects: { key: string; name: string }[]
  open_issue_count: number
  active_issues: { identifier: string; title: string; status: string }[]
}

export interface PendingInvite {
  id: string
  email: string
  role: MemberRole
  invited_by: string
  created_at: string
}

export interface Project {
  id: string
  name: string
  key: string
  description: string
  icon: string
  color: string
  issue_count: number
  lead: User | null
  start_date?: string | null
  target_date?: string | null
  status?: 'planning' | 'active' | 'completed'
  created_at: string
  updated_at: string
}

export interface ProjectMember {
  id: string
  user: User
  role: 'member' | 'admin' | 'owner'
  created_at: string
}

export interface Label {
  id: string
  name: string
  color: string
}

export interface WorkflowState {
  id: string
  name: string
  color: string
  type: WorkflowStateType
  position: number
  issue_count: number
}

export interface Epic {
  id: string
  name: string
  description: string
  status: 'backlog' | 'in_progress' | 'done' | 'cancelled'
  color: string
  owner: string | null
  owner_name: string | null
  target_date: string | null
  initiative_id?: string | null
  initiative_name?: string | null
  issue_count: number
  created_at: string
  updated_at: string
}

export interface Attachment {
  id: string
  filename: string
  file_size: number
  content_type: string
  url: string
  uploaded_by_name: string | null
  created_at: string
}

export interface IssueRelation {
  id: string
  relation_type: RelationType
  direction: 'outgoing' | 'incoming'
  issue: { identifier: string; title: string; status: string }
}

export interface Issue {
  id: string
  identifier: string
  title: string
  description?: string
  status: IssueStatus
  priority: IssuePriority
  position: string
  creator?: User
  assignee: User | null
  labels: Label[]
  workflow_state_id: string | null
  is_triage: boolean
  cycle_id: string | null
  cycle_name: string | null
  epic_id: string | null
  epic_name: string | null
  parent_id: string | null
  parent?: { id: string; identifier: string; title: string; status: string; priority: string; assignee: User | null }
  sub_issues?: { id: string; identifier: string; title: string; status: string; priority: string; assignee: User | null }[]
  sub_issue_count?: number
  completed_sub_issue_count?: number
  relations?: IssueRelation[]
  attachments?: Attachment[]
  start_date: string | null
  due_date: string | null
  estimate: number | null
  project_key?: string
  project_name?: string
  created_at: string
  updated_at: string
}

export interface Comment {
  id: string
  author: User
  body: string
  created_at: string
  updated_at: string
}

export interface Activity {
  id: string
  actor: User
  verb: string
  data: Record<string, unknown>
  created_at: string
}

export interface Notification {
  id: string
  type: string
  title: string
  data: Record<string, unknown>
  is_read: boolean
  is_archived: boolean
  step_count: number
  issue_id: string | null
  created_at: string
  updated_at: string
}

/** One row per project in the consolidated dashboard team_health payload.
 *  Delivered by GET /api/v1/analytics/dashboard/ — no per-project fetches needed. */
export interface ProjectHealthRow {
  project_id: string
  project_key: string
  project_name: string
  project_color: string
  // Active sprint — all null when no active cycle exists for this project
  cycle_id: string | null
  cycle_name: string | null
  start_date: string | null
  end_date: string | null
  total_issues: number
  done_issues: number
  in_progress_issues: number
  // Nearest upcoming milestone — all null when no qualifying epic exists
  next_milestone_id: string | null
  next_milestone_name: string | null
  next_milestone_date: string | null
  next_milestone_progress: number | null
}
