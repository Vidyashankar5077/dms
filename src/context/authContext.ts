import { createContext } from 'react'
import type { AuthSession } from '@/schemas/session'

export interface AuthContextValue {
  /** The active session, or `null` when signed out. */
  session: AuthSession | null
  isAuthenticated: boolean
  /** Persist a freshly validated session and mark the user signed in. */
  signIn: (session: AuthSession) => void
  /** End the session and drop all cached server data. */
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
