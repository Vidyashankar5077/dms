import { AlertTriangle, CheckCircle2, FileUp, RotateCcw, Undo2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IconTitle, Spinner } from '@/components/common'
import { CARD_HEADER_DIVIDED } from '@/lib/styles'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ROUTES } from '@/constants/routes'
import { useUploads, type UploadItem } from '@/hooks/useUploadDocument'
import { useUploadProgress } from '@/lib/uploadTracker'
import type { UploadFormValues } from '@/schemas/upload'
import { getErrorMessage } from '@/services/errors'

interface RecentUploadsProps {
  onCancel: (uploadId: string) => void
  onRetry: (item: UploadItem) => void
  /** Puts the failed upload's values back into the form. */
  onEdit: (values: UploadFormValues) => void
  onDismiss: (mutationId: number) => void
}

/**
 * The upload activity list: where the optimistic feedback lives. An upload
 * appears here the instant the form is submitted, shows its live progress, and
 * ends as "uploaded" or as a failure that keeps everything needed to retry.
 */
export function RecentUploads({ onCancel, onRetry, onEdit, onDismiss }: RecentUploadsProps) {
  const uploads = useUploads()
  if (uploads.length === 0) return null

  return (
    <section aria-labelledby="recent-uploads-title" className="mb-5">
      <Card>
        <CardHeader className={CARD_HEADER_DIVIDED}>
          <CardTitle id="recent-uploads-title">
            <IconTitle icon={FileUp}>Recent uploads</IconTitle>
          </CardTitle>
          <CardDescription>
            Uploads appear here immediately and are confirmed by the server. If one fails, nothing is lost.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {uploads.map((item) => (
              <UploadRow
                key={item.mutationId}
                item={item}
                onCancel={onCancel}
                onRetry={onRetry}
                onEdit={onEdit}
                onDismiss={onDismiss}
              />
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}

function UploadRow({
  item,
  onCancel,
  onRetry,
  onEdit,
  onDismiss,
}: { item: UploadItem } & Pick<RecentUploadsProps, 'onCancel' | 'onRetry' | 'onEdit' | 'onDismiss'>) {
  const progress = useUploadProgress(item.uploadId)
  const name = item.values.file.name
  const tagCount = item.values.tags.length

  return (
    <li className="rounded-lg border p-3" data-status={item.status}>
      <div className="flex items-start gap-3">
        <StatusIcon status={item.status} cancelled={item.cancelled} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={name}>
            {name}
          </p>
          <p className="text-xs text-muted-foreground">
            {item.values.majorHead} › {item.values.minorHead}
            {tagCount > 0 ? ` · ${tagCount} tag${tagCount === 1 ? '' : 's'}` : ''}
          </p>

          {item.status === 'pending' ? (
            <div className="mt-2 space-y-1.5" role="status">
              <p className="text-xs text-muted-foreground">
                {progress?.phase === 'processing'
                  ? 'Processing on the server…'
                  : progress?.percent == null
                    ? 'Uploading…'
                    : `Uploading… ${progress.percent}%`}
              </p>
              <Progress
                value={progress?.phase === 'processing' ? 100 : (progress?.percent ?? 0)}
                aria-label={`Upload progress for ${name}`}
              />
            </div>
          ) : null}

          {item.status === 'success' ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Uploaded.{' '}
              <Link to={ROUTES.search} className="font-medium text-foreground underline underline-offset-2">
                Find it in Search
              </Link>
            </p>
          ) : null}

          {item.status === 'error' ? (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {item.cancelled ? 'Cancelled before it finished.' : getErrorMessage(item.error)}{' '}
              <span className="text-muted-foreground">Nothing was added.</span>
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {item.status === 'pending' ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onCancel(item.uploadId)}
              disabled={progress?.phase === 'processing'}
            >
              <X aria-hidden="true" />
              Cancel
            </Button>
          ) : null}
          {item.status === 'error' ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => onRetry(item)}>
                <RotateCcw aria-hidden="true" />
                Retry
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(item.values)}>
                <Undo2 aria-hidden="true" />
                Edit again
              </Button>
            </>
          ) : null}
          {item.status !== 'pending' ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Dismiss ${name}`}
              onClick={() => onDismiss(item.mutationId)}
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  )
}

function StatusIcon({ status, cancelled }: { status: UploadItem['status']; cancelled: boolean }) {
  if (status === 'pending') return <Spinner className="mt-0.5 shrink-0" />
  if (status === 'success') return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
  return cancelled ? (
    <FileUp className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  ) : (
    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
  )
}
