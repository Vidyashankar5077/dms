import { X } from 'lucide-react'
import { Spinner } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import type { UploadProgress } from '@/hooks/useUploadDocument'

interface UploadProgressBarProps {
  progress: UploadProgress
  fileName: string | undefined
  onCancel: () => void
}

export function UploadProgressBar({ progress, fileName, onCancel }: UploadProgressBarProps) {
  const { percent, phase } = progress
  const label =
    phase === 'processing'
      ? 'Processing on the server…'
      : percent === null
        ? 'Uploading…'
        : `Uploading… ${percent}%`

  return (
    <div role="status" aria-live="polite" className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <Spinner className="shrink-0" />
          <span className="truncate">{label}</span>
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={phase === 'processing'}>
          <X aria-hidden="true" />
          Cancel
        </Button>
      </div>
      <Progress
        value={phase === 'processing' ? 100 : (percent ?? 0)}
        aria-label={fileName ? `Upload progress for ${fileName}` : 'Upload progress'}
        className={percent === null && phase === 'uploading' ? 'animate-pulse' : undefined}
      />
    </div>
  )
}
