export function dueDateClass(date: string | null | undefined): string {
  if (!date) return 'text-[var(--text-muted)]'
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (d < today) return 'text-red-500'
  if (d.getTime() === today.getTime()) return 'text-orange-400'
  return 'text-[var(--text-muted)]'
}

export function formatDueDate(date: string | null | undefined): string {
  if (!date) return ''
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (d < today) return 'Overdue'
  if (d.getTime() === today.getTime()) return 'Today'
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000)
  if (diff === 1) return 'Tomorrow'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
