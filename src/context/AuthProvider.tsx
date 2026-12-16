import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { queryClient } from '@/lib/queryClient'
import type { AuthSession } from '@/schemas/session'
import { setUnauthorizedHandler } from '@/services/apiClient'
import { clearSearchCache } from '@/services/searchCache'
import {
  SESSION_STORAGE_KEY,
  clearSession,
  loadSession,
  saveSession,
} from '@/services/sessionPersistence'
import { AuthContext, type AuthContextValue } from './authContext'

const SESSION_REJECTED_TOAST_ID = 'session-rejected'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => loadSession())
  const [sessionRejected, setSessionRejected] = useState(false)

  const signIn = useCallback((next: AuthSession) => {
    saveSession(next)
    setSession(next)
    setSessionRejected(false)
  }, [])

  /** Ends the session. Called only by an explicit user action (sign out, or "Sign in again"). */
  const signOut = useCallback(() => {
    clearSession()
    setSession(null)
    setSessionRejected(false)
    // Cached results belong to the previous user; never show them to the next
    // (neither the in-memory ones nor the offline copy in IndexedDB).
    queryClient.clear()
    void clearSearchCache()
  }, [])

  // A 401 on an authenticated request means the server no longer accepts the token. The user
  // stays signed in (a session ends only when the user signs out); they are told, once, and
  // offered "Sign in again". Nothing is cleared, so the page and cached results stay usable.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (loadSession() === null) return
      setSessionRejected(true)
      toast.error('The server did not accept your session', {
        id: SESSION_REJECTED_TOAST_ID,
        description: 'Your sign-in may have expired. You are still signed in; sign in again to continue working with the server.',
        action: { label: 'Sign in again', onClick: () => signOut() },
      })
    })
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  // Keep tabs in sync: signing out (or in) elsewhere updates this tab.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== null && event.key !== SESSION_STORAGE_KEY) return
      const stored = loadSession()
      setSession(stored)
      // Signed in (again) or out in another tab: any earlier rejection no longer applies.
      setSessionRejected(false)
      if (stored === null) {
        queryClient.clear()
        void clearSearchCache()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ session, isAuthenticated: session !== null, sessionRejected, signIn, signOut }),
    [session, sessionRejected, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
