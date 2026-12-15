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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() => loadSession())

  const signIn = useCallback((next: AuthSession) => {
    saveSession(next)
    setSession(next)
  }, [])

  const signOut = useCallback(() => {
    clearSession()
    setSession(null)
    // Cached results belong to the previous user; never show them to the next
    // (neither the in-memory ones nor the offline copy in IndexedDB).
    queryClient.clear()
    void clearSearchCache()
  }, [])

  // A 401 on an authenticated request means the token is no longer valid.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (loadSession() === null) return
      signOut()
      toast.error('Your session has expired', { description: 'Please sign in again.' })
    })
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  // Keep tabs in sync: signing out (or in) elsewhere updates this tab.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== null && event.key !== SESSION_STORAGE_KEY) return
      const stored = loadSession()
      setSession(stored)
      if (stored === null) {
        queryClient.clear()
        void clearSearchCache()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ session, isAuthenticated: session !== null, signIn, signOut }),
    [session, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
