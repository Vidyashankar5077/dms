import { Info } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

interface PreviewNoticeProps {
  phase: string
  children: string
}

/**
 * Marks UI that is built but not yet wired to the backend, so nothing in the
 * foundation phase is mistaken for a working integration.
 */
export function PreviewNotice({ phase, children }: PreviewNoticeProps) {
  return (
    <Alert className="mb-5">
      <Info aria-hidden="true" />
      <AlertTitle>Interface preview</AlertTitle>
      <AlertDescription>
        {children} (connected in {phase})
      </AlertDescription>
    </Alert>
  )
}
