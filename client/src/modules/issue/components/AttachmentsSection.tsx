import { useRef } from 'react'
import { Paperclip, FileText, Image, Film, Archive, Trash2, Download } from 'lucide-react'
import toast from 'react-hot-toast'
import { useUploadAttachment, useDeleteAttachment } from '../hooks/useAttachments'
import type { Attachment } from '@/shared/types/models'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function FileIcon({ contentType }: { contentType: string }) {
  if (contentType.startsWith('image/')) return <Image size={14} className="shrink-0 text-blue-400" />
  if (contentType.startsWith('video/')) return <Film size={14} className="shrink-0 text-purple-400" />
  if (contentType.includes('zip') || contentType.includes('tar') || contentType.includes('gzip'))
    return <Archive size={14} className="shrink-0 text-yellow-400" />
  return <FileText size={14} className="shrink-0 text-[var(--text-muted)]" />
}

interface Props {
  attachments: Attachment[]
  projectKey: string
  identifier: string
}

export function AttachmentsSection({ attachments, projectKey, identifier }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const upload = useUploadAttachment(projectKey, identifier)
  const deleteAttachment = useDeleteAttachment(projectKey, identifier)

  async function handleFiles(files: FileList | null) {
    if (!files) return
    const arr = Array.from(files)
    if (attachments.length + arr.length > 10) {
      toast.error('Maximum 10 attachments per task')
      return
    }
    for (const file of arr) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 10 MB limit`)
        continue
      }
      await upload.mutateAsync(file)
    }
  }

  return (
    <div className="mt-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs text-[var(--text-muted)]">
          {attachments.length}/10 files
        </span>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={attachments.length >= 10 || upload.isPending}
          className="flex items-center gap-1 rounded border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          <Paperclip size={11} /> Attach files
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {attachments.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No attachments yet.</p>
      ) : (
        <div className="space-y-1">
          {attachments.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-2 rounded border border-[var(--border)] px-3 py-2 text-xs"
            >
              <FileIcon contentType={a.content_type} />
              <a
                href={a.url}
                target="_blank"
                rel="noreferrer"
                className="flex-1 truncate text-[var(--text-primary)] hover:underline"
              >
                {a.filename}
              </a>
              <span className="shrink-0 text-[var(--text-muted)]">{formatBytes(a.file_size)}</span>
              <a
                href={a.url}
                download={a.filename}
                className="shrink-0 rounded p-0.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                <Download size={12} />
              </a>
              <button
                type="button"
                onClick={() => deleteAttachment.mutate(a.id)}
                className="shrink-0 rounded p-0.5 text-[var(--text-muted)] transition-colors hover:text-red-400"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
