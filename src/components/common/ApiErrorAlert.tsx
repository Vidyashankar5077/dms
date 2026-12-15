import { AlertTriangle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { getErrorMessage, isApiError, type ApiErrorKind } from '@/services/errors'

const TITLES: Record<ApiErrorKind, string> = {
  network: 'Connection problem',
  timeout: 'Request timed out',
  unauthorized: 'Not authorised',
  business: 'Request not accepted',
  server: 'Server error',
  'unexpected-response': 'Unexpected server response',
}

/** Presents any error from the API layer consistently, including safe diagnostics. */
export function ApiErrorAlert({ error, title }: { error: unknown; title?: string }) {
  const kind = isApiError(error) ? error.kind : undefined
  const details = isApiError(error) ? error.details : undefined

  return (
    <Alert variant="destructive" role="alert">
      <AlertTriangle aria-hidden="true" />
      <AlertTitle>{title ?? (kind ? TITLES[kind] : 'Something went wrong')}</AlertTitle>
      <AlertDescription>
        <p>{getErrorMessage(error)}</p>
        {details ? (
          <details className="mt-2">
            <summary className="cursor-pointer text-xs underline-offset-2 hover:underline">
              Technical details (structure only, no values)
            </summary>
            <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs text-foreground">
              {details}
            </pre>
          </details>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
