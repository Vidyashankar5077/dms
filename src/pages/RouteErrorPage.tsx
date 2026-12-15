import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants/routes'

/** Rendered by the router when a route throws while rendering or loading. */
export default function RouteErrorPage() {
  const error = useRouteError()
  const description = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'An unexpected error occurred.'

  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <ErrorState
        title="This page failed to load"
        description={description}
        onRetry={() => window.location.reload()}
        action={
          <Button asChild variant="ghost">
            <Link to={ROUTES.dashboard}>Go to dashboard</Link>
          </Button>
        }
      />
    </div>
  )
}
