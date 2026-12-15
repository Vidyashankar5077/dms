import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { getRedirectTarget } from './types'

/** Keeps signed-in users away from the login screen. */
export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  if (isAuthenticated) {
    return <Navigate to={getRedirectTarget(location.state) ?? ROUTES.dashboard} replace />
  }
  return children
}
