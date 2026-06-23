import { useState, useRef } from 'react'
import { useMembers } from '@/modules/workspace/hooks/useMembers'
import { cn } from '@/shared/lib/utils'

interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit?: () => void
  placeholder?: string
  rows?: number
  autoFocus?: boolean
}

/**
 * Textarea with @mention autocomplete. Typing "@" pops a member list;
 * ↑↓ navigate, Enter/Tab insert, Esc dismiss. ⌘Enter submits.
 */
export function MentionTextarea({ value, onChange, onSubmit, placeholder, rows = 3, autoFocus }: Props) {
  const { data: members = [] } = useMembers()
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [highlight, setHighlight] = useState(0)
  const ref = useRef<HTMLTextAreaElement>(null)

  const suggestions = mentionQuery !== null
    ? members
        .filter((m) => {
          const name = (m.user.full_name || m.user.email).toLowerCase()
          return name.includes(mentionQuery.toLowerCase())
        })
        .slice(0, 5)
    : []

  function detectMention(text: string, caret: number) {
    const before = text.slice(0, caret)
    const match = before.match(/(^|\s)@([\w.-]*)$/)
    setMentionQuery(match ? match[2] : null)
    setHighlight(0)
  }

  function insertMention(name: string) {
    const el = ref.current
    if (!el) return
    const caret = el.selectionStart
    const before = value.slice(0, caret).replace(/@([\w.-]*)$/, `@${name.replace(/\s+/g, '')} `)
    const after = value.slice(caret)
    onChange(before + after)
    setMentionQuery(null)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(before.length, before.length)
    })
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionQuery !== null && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlight((h) => Math.min(h + 1, suggestions.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlight((h) => Math.max(h - 1, 0))
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        const m = suggestions[highlight]
        insertMention(m.user.full_name || m.user.email.split('@')[0])
        return
      }
      if (e.key === 'Escape') {
        e.stopPropagation()
        setMentionQuery(null)
        return
      }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      onSubmit?.()
    }
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => {
          onChange(e.target.value)
          detectMention(e.target.value, e.target.selectionStart)
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => setTimeout(() => setMentionQuery(null), 150)}
        placeholder={placeholder}
        rows={rows}
        className="w-full resize-none rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
      />
      {mentionQuery !== null && suggestions.length > 0 && (
        <div className="absolute bottom-full left-3 z-20 mb-1 w-56 rounded-lg border border-[var(--border)] bg-[var(--background)] p-1 shadow-2xl">
          {suggestions.map((m, i) => (
            <button
              key={m.user.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                insertMention(m.user.full_name || m.user.email.split('@')[0])
              }}
              onMouseMove={() => setHighlight(i)}
              className={cn(
                'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] text-[var(--text-primary)]',
                i === highlight && 'bg-[var(--surface-hover)]',
              )}
            >
              <span className="flex size-5 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-semibold text-white">
                {(m.user.full_name || m.user.email).charAt(0).toUpperCase()}
              </span>
              <span className="truncate">{m.user.full_name || m.user.email}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
