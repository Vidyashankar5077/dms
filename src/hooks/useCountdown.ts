import { useCallback, useEffect, useState } from 'react'

/**
 * Simple client-side countdown (seconds), used for the "resend OTP" cooldown.
 * This is a UX convenience only; the server's own throttling is unknown.
 */
export function useCountdown(initialSeconds = 0) {
  const [remaining, setRemaining] = useState(initialSeconds)

  useEffect(() => {
    if (remaining <= 0) return
    const id = window.setTimeout(() => setRemaining((s) => s - 1), 1000)
    return () => window.clearTimeout(id)
  }, [remaining])

  const start = useCallback((seconds: number) => setRemaining(seconds), [])

  return { remaining, isRunning: remaining > 0, start }
}
