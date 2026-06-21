export const IssueStatus = {
  BACKLOG: 'backlog',
  TODO: 'todo',
  IN_PROGRESS: 'in_progress',
  IN_REVIEW: 'in_review',
  DONE: 'done',
  CANCELLED: 'cancelled',
} as const
export type IssueStatus = (typeof IssueStatus)[keyof typeof IssueStatus]

export const IssuePriority = {
  URGENT: 'urgent',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
  NONE: 'none',
} as const
export type IssuePriority = (typeof IssuePriority)[keyof typeof IssuePriority]

export const MemberRole = {
  OWNER: 'owner',
  ADMIN: 'admin',
  MEMBER: 'member',
} as const
export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole]

export const WorkflowStateType = {
  BACKLOG: 'backlog',
  UNSTARTED: 'unstarted',
  STARTED: 'started',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const
export type WorkflowStateType = (typeof WorkflowStateType)[keyof typeof WorkflowStateType]

export const RelationType = {
  BLOCKS: 'blocks',
  BLOCKED_BY: 'blocked_by',
  DUPLICATES: 'duplicates',
  RELATES_TO: 'relates_to',
} as const
export type RelationType = (typeof RelationType)[keyof typeof RelationType]
