import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/common'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants/routes'

export default function NotFoundPage() {
  return (
    <EmptyState
      className="py-24"
      icon={FileQuestion}
      title="Page not found"
      description="The page you are looking for does not exist or has been moved."
      action={
        <Button asChild>
          <Link to={ROUTES.dashboard}>Back to dashboard</Link>
        </Button>
      }
    />
  )
}
