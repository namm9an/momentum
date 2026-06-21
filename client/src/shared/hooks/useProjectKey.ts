import { matchPath, useLocation } from 'react-router-dom'

/**
 * Current team key derived from the URL. Works anywhere in the tree —
 * unlike useParams(), which inside the /app layout route cannot see
 * child-route params (Sidebar, CommandPalette, etc. live in the layout).
 */
export function useProjectKey(): string | undefined {
  const { pathname } = useLocation()
  return matchPath('/app/projects/:key/*', pathname)?.params.key
}
