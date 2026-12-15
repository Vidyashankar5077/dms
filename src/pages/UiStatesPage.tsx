import { FileText } from 'lucide-react'
import { toast } from 'sonner'
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormSkeleton,
  PageHeader,
  PageLoader,
  StatCardSkeleton,
  TableSkeleton,
} from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** Development-only gallery of shared states (route is not registered in production builds). */
export default function UiStatesPage() {
  return (
    <>
      <PageHeader
        title="UI states"
        description="Development gallery of the shared loading, empty and error states."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Loading: table</CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <TableSkeleton />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Loading: page, stat, form</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <PageLoader />
            <StatCardSkeleton />
            <FormSkeleton fields={2} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Empty</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={FileText}
              title="No documents found"
              description="Try adjusting or clearing your filters."
              action={<Button variant="outline">Clear filters</Button>}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Error</CardTitle>
          </CardHeader>
          <CardContent>
            <ErrorState onRetry={() => toast.success('Retry clicked')} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Confirmation and notifications</CardTitle>
            <CardDescription>Confirm dialog plus success and error toasts.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <ConfirmDialog
              trigger={<Button variant="destructive">Open confirm dialog</Button>}
              title="Discard changes?"
              description="Unsaved changes will be lost."
              confirmLabel="Discard"
              onConfirm={() => toast.success('Changes discarded')}
            />
            <Button variant="outline" onClick={() => toast.success('Saved successfully')}>
              Success toast
            </Button>
            <Button variant="outline" onClick={() => toast.error('Something failed')}>
              Error toast
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
