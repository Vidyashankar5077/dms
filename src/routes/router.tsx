import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { PageLoader } from '@/components/common/LoadingState'
import { AppLayout } from '@/components/layout/AppLayout'
import { AuthLayout } from '@/components/layout/AuthLayout'
import RouteErrorPage from '@/pages/RouteErrorPage'
import { ProtectedRoute } from './ProtectedRoute'
import { PublicOnlyRoute } from './PublicOnlyRoute'
import type { RouteHandle } from './types'

/** Pages are code-split; each route's module is loaded on first visit. */
const page = (load: () => Promise<{ default: React.ComponentType }>) => ({
  lazy: async () => ({ Component: (await load()).default }),
})

const handle = (title: string): RouteHandle => ({ title })

const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [{ path: 'ui-states', handle: handle('UI states'), ...page(() => import('@/pages/UiStatesPage')) }]
  : []

export const router = createBrowserRouter([
  {
    element: (
      <PublicOnlyRoute>
        <AuthLayout />
      </PublicOnlyRoute>
    ),
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      { path: 'login', handle: handle('Sign in'), ...page(() => import('@/pages/LoginPage')) },
    ],
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      { index: true, handle: handle('Dashboard'), ...page(() => import('@/pages/DashboardPage')) },
      { path: 'upload', handle: handle('Upload Document'), ...page(() => import('@/pages/UploadPage')) },
      { path: 'search', handle: handle('Search Documents'), ...page(() => import('@/pages/SearchPage')) },
      {
        path: 'documents/details',
        handle: handle('Document Details'),
        ...page(() => import('@/pages/DocumentDetailsPage')),
      },
      {
        path: 'admin/users',
        handle: handle('User Management'),
        ...page(() => import('@/pages/AdminUsersPage')),
      },
      ...devRoutes,
      { path: '*', handle: handle('Page not found'), ...page(() => import('@/pages/NotFoundPage')) },
    ],
  },
])
