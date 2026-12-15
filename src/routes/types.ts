/** Custom data attached to route objects via `handle`. */
export interface RouteHandle {
  title?: string
}

/** Router state set when an unauthenticated visitor is sent to login. */
export interface LoginRedirectState {
  from: string
}

/**
 * Extracts the post-login destination from router state. Only same-origin,
 * absolute-path targets are accepted (guards against open redirects such as
 * `//evil.example` or `https://evil.example`).
 */
export function getRedirectTarget(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('from' in state)) return null
  const from = (state as { from: unknown }).from
  if (typeof from !== 'string') return null
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null
  return from
}
