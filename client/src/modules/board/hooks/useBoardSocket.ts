import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { WebSocketManager } from '@/shared/lib/ws'
import { getAccessToken } from '@/shared/lib/api'
import { useAuthStore } from '@/modules/auth/stores/authStore'
import { queryKeys } from '@/shared/lib/queryClient'
import { boardQueryKey } from './useBoardIssues'
import type { Issue } from '@/shared/types/models'

const WS_BASE = import.meta.env.VITE_WS_URL ??
  `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`

export function useBoardSocket(projectKey: string) {
  const qc = useQueryClient()
  const wsRef = useRef<WebSocketManager | null>(null)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  useEffect(() => {
    if (!projectKey || !isAuthenticated) return

    const token = getAccessToken()
    if (!token) return

    const url = `${WS_BASE}/ws/board/${projectKey}/?token=${token}`
    const ws = new WebSocketManager(url)
    wsRef.current = ws

    const bqk = boardQueryKey(projectKey)

    ws.subscribe('issue.moved', (msg) => {
      const { identifier, workflow_state_id, position, status } = msg as {
        identifier: string
        workflow_state_id: string
        position: string
        status: Issue['status']
      }
      qc.setQueryData<Issue[]>(
        bqk,
        (issues) => {
          if (!Array.isArray(issues)) return issues
          return issues.map((i) =>
            i.identifier === identifier ? { ...i, workflow_state_id, position, status } : i,
          )
        },
      )
    })

    ws.subscribe('issue.created', () => {
      qc.invalidateQueries({ queryKey: bqk })
    })

    ws.subscribe('issue.deleted', (msg) => {
      const { identifier } = msg as { identifier: string }
      qc.setQueryData<Issue[]>(
        bqk,
        (issues) => {
          if (!Array.isArray(issues)) return issues
          return issues.filter((i) => i.identifier !== identifier)
        },
      )
    })

    ws.subscribe('issue.updated', (msg) => {
      const { identifier } = msg as { identifier: string }
      qc.invalidateQueries({ queryKey: bqk })
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(identifier) })
      qc.invalidateQueries({ queryKey: queryKeys.issues.activity(identifier) })
    })

    ws.subscribe('issue.bulk_updated', () => {
      qc.invalidateQueries({ queryKey: bqk })
    })

    ws.subscribe('comment.created', (msg) => {
      const { identifier } = msg as { identifier: string }
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(identifier) })
      qc.invalidateQueries({ queryKey: queryKeys.issues.activity(identifier) })
    })

    ws.connect()

    return () => ws.disconnect()
  }, [projectKey, isAuthenticated]) // eslint-disable-line react-hooks/exhaustive-deps
}
