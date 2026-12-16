import { KeyRound, LogIn } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'

/**
 * Shown while the server rejects the saved token (HTTP 401). The user is still signed in:
 * a session ends only when they choose to. "Sign in again" ends it and opens the login page,
 * which returns to the current page afterwards.
 */
export function SessionRejectedBanner() {
  const { sessionRejected, signOut } = useAuth()
  if (!sessionRejected) return null

  return (
    <Alert variant="destructive" role="alert" className="mb-4">
      <KeyRound aria-hidden="true" />
      <AlertTitle>The server did not accept your session</AlertTitle>
      <AlertDescription>
        <p>
          Your sign-in may have expired. You are still signed in, but uploads and searches will fail until you sign in
          again.
        </p>
        <Button size="sm" variant="outline" className="mt-2" onClick={signOut}>
          <LogIn aria-hidden="true" />
          Sign in again
        </Button>
      </AlertDescription>
    </Alert>
  )
}
