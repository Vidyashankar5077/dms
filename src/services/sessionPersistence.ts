import { sessionSchema, type AuthSession } from '@/schemas/session'

/**
 * Persists the session in `localStorage` (decision: survives reloads and new
 * tabs). Trade-off: readable by any script on the origin, so XSS would expose
 * the token. See README / API docs §9.
 */
export const SESSION_STORAGE_KEY = 'dms.session'

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = sessionSchema.safeParse(JSON.parse(raw))
    if (parsed.success) return parsed.data
    localStorage.removeItem(SESSION_STORAGE_KEY)
    return null
  } catch {
    // Corrupt JSON or storage unavailable (private mode): treat as signed out.
    return null
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage unavailable; nothing to clear.
  }
}

export function getStoredToken(): string | null {
  return loadSession()?.token ?? null
}
