import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import type { LoginRedirectState } from './types'

/** Renders `children` only for a signed-in user; otherwise redirects to login. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    const state: LoginRedirectState = { from: `${location.pathname}${location.search}` }
    return <Navigate to={ROUTES.login} replace state={state} />
  }
  return children
}
