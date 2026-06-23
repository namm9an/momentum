import ReactMarkdown from 'react-markdown'

// Turn "@name" tokens into markdown links so the renderer can style them
function linkifyMentions(body: string): string {
  return body.replace(/(^|\s)@([\w][\w.-]*)/g, '$1[@$2](#mention)')
}

/** Compact markdown renderer for comment bodies, with @mention highlighting. */
export function CommentBody({ body }: { body: string }) {
  return (
    <div className="min-w-0 flex-1 text-sm leading-relaxed text-[var(--text-primary)] [&>*+*]:mt-1.5">
      <ReactMarkdown
        components={{
          p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
          a: ({ href, children }) =>
            href === '#mention' ? (
              <span className="rounded bg-[var(--accent)]/10 px-1 py-0.5 text-[13px] font-medium text-[var(--accent)]">
                {children}
              </span>
            ) : (
              <a href={href} target="_blank" rel="noreferrer" className="text-[var(--accent)] underline underline-offset-2">
                {children}
              </a>
            ),
          code: ({ children }) => (
            <code className="rounded bg-[var(--surface-hover)] px-1 py-0.5 font-mono text-[12px]">{children}</code>
          ),
          pre: ({ children }) => (
            <pre className="overflow-x-auto rounded-md bg-[var(--surface-hover)] p-2.5 font-mono text-[12px]">{children}</pre>
          ),
          ul: ({ children }) => <ul className="list-disc pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5">{children}</ol>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-[var(--border)] pl-3 text-[var(--text-muted)]">{children}</blockquote>
          ),
          h1: ({ children }) => <p className="font-semibold">{children}</p>,
          h2: ({ children }) => <p className="font-semibold">{children}</p>,
          h3: ({ children }) => <p className="font-semibold">{children}</p>,
        }}
      >
        {linkifyMentions(body)}
      </ReactMarkdown>
    </div>
  )
}
