import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LandingPage } from '@/app/pages/LandingPage'
import { LoginForm } from '@/modules/auth/components/LoginForm'
import { RegisterForm } from '@/modules/auth/components/RegisterForm'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { AuthProvider } from './providers/AuthProvider'
import { AppShell } from '@/shared/components/layout/AppShell'
import { ProjectList } from '@/modules/project/components/ProjectList'
import { IssueListView } from '@/modules/issue/components/IssueListView'
import { BoardView } from '@/modules/board/components/BoardView'
import { MyIssuesPage } from '@/modules/issue/components/MyIssuesPage'
import { CycleList, CycleDetail, SprintPlanningPage } from '@/modules/cycle'
import { EpicList, EpicDetail } from '@/modules/epic'
import { SprintReportsPage, InsightsPage } from '@/modules/reports'
import { TriagePage, GlobalTriagePage } from '@/modules/triage'
import { SettingsPage } from '@/app/pages/SettingsPage'
import { MembersPage } from '@/app/pages/MembersPage'
import { ProjectSettingsPage } from '@/app/pages/ProjectSettingsPage'
import { ViewsPage, ViewDetail } from '@/modules/views'
import { RoadmapPage } from '@/modules/roadmap'
import { InboxPage } from '@/modules/notifications/components/InboxPage'
import type { ReactNode } from 'react'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

function PublicRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) return <Navigate to="/app" replace />
  return <>{children}</>
}

export function AppRouter() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Routes>
          {/* Public routes — redirect to /app if already logged in */}
          <Route path="/login" element={<PublicRoute><LoginForm /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute><RegisterForm /></PublicRoute>} />

          {/* Protected app routes */}
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/app/my-tasks" replace />} />
            <Route path="my-tasks" element={<MyIssuesPage />} />
            <Route path="projects" element={<ProjectList />} />
            <Route path="projects/:key/board" element={<BoardView />} />
            <Route path="projects/:key/issues" element={<IssueListView />} />
            <Route path="projects/:key/cycles" element={<CycleList />} />
            <Route path="projects/:key/cycles/:cycleId" element={<CycleDetail />} />
            <Route path="projects/:key/cycles/:cycleId/planning" element={<SprintPlanningPage />} />
            <Route path="projects/:key/cycles/:cycleId/reports" element={<SprintReportsPage />} />
            <Route path="projects/:key/insights" element={<InsightsPage />} />
            <Route path="projects/:key/triage" element={<TriagePage />} />
            <Route path="projects/:key/epics" element={<EpicList />} />
            <Route path="projects/:key/epics/:epicId" element={<EpicDetail />} />
            <Route path="projects/:key/settings" element={<ProjectSettingsPage />} />
            <Route path="triage" element={<GlobalTriagePage />} />
            <Route path="views" element={<ViewsPage />} />
            <Route path="views/:viewId" element={<ViewDetail />} />
            <Route path="roadmap" element={<RoadmapPage />} />
            <Route path="notifications" element={<InboxPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="members" element={<MembersPage />} />
          </Route>

          {/* Landing page */}
          <Route path="/" element={<LandingPage />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
