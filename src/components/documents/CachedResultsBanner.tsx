import { formatDistanceToNow } from 'date-fns'
import { CloudOff, RefreshCw } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

interface CachedResultsBannerProps {
  /** Epoch milliseconds when these results were saved. */
  cachedAt: number
  retrying: boolean
  onRetry: () => void
}

/**
 * Shown when the results come from the offline copy instead of the server.
 * It says why, how old the data is, and that it will refresh by itself.
 */
export function CachedResultsBanner({ cachedAt, retrying, onRetry }: CachedResultsBannerProps) {
  const online = useOnlineStatus()
  const age = formatDistanceToNow(cachedAt, { addSuffix: true })

  return (
    <Alert className="mx-6 mb-4 w-auto border-warning/50 bg-warning/10" role="status">
      <CloudOff aria-hidden="true" />
      <AlertTitle>{online ? 'The server could not be reached' : 'You are offline'}</AlertTitle>
      <AlertDescription>
        <p>
          Showing results saved {age}. They may be out of date. This page tries again every few minutes and when your
          connection returns.
        </p>
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry} disabled={retrying}>
          <RefreshCw className={retrying ? 'animate-spin' : undefined} aria-hidden="true" />
          Try again now
        </Button>
      </AlertDescription>
    </Alert>
  )
}
