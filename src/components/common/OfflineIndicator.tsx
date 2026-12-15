import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

/**
 * Header badge shown only while the browser reports no connection. The pill is
 * a polite live region, so screen readers are told when the state changes.
 */
export function OfflineIndicator() {
  const online = useOnlineStatus()
  return (
    <div role="status" aria-live="polite">
      {online ? null : (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/50 bg-warning/10 px-2.5 py-1 text-xs font-medium text-foreground">
          <WifiOff className="size-3.5" aria-hidden="true" />
          <span>Offline</span>
        </span>
      )}
    </div>
  )
}
