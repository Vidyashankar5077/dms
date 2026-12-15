import { CheckCircle2, Loader2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import type { ZipState } from '@/hooks/useZipDownload'
import { formatFileSize } from '@/utils/file'
import type { ZipFailure } from '@/workers/zipProtocol'

interface ZipProgressDialogProps {
  state: ZipState
  onCancel: () => void
  onClose: () => void
}

/** Blocking progress for a ZIP run; the archive itself is built in a Web Worker. */
export function ZipProgressDialog({ state, onCancel, onClose }: ZipProgressDialogProps) {
  const open = state.phase !== 'idle'
  const running = state.phase === 'collecting' || state.phase === 'zipping'

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !running && onClose()}>
      <DialogContent
        showCloseButton={!running}
        onInteractOutside={(event) => running && event.preventDefault()}
        onEscapeKeyDown={(event) => running && event.preventDefault()}
        data-in-worker={state.phase === 'done' ? String(state.inWorker) : undefined}
      >
        {state.phase === 'collecting' ? (
          <>
            <Header title="Finding documents…" description="Gathering every matching result before the ZIP is built." />
            <Progress value={state.total ? Math.min(100, (state.collected / state.total) * 100) : undefined} aria-label="Collecting results" />
            <p className="text-sm text-muted-foreground" role="status">
              {state.collected.toLocaleString()}
              {state.total !== undefined ? ` of ${state.total.toLocaleString()}` : ''} documents found
            </p>
          </>
        ) : state.phase === 'zipping' ? (
          <>
            <Header title="Creating ZIP…" description="Files are downloaded and compressed in the background, so the page stays responsive." />
            <Progress
              value={state.total ? (state.completed / state.total) * 100 : 0}
              aria-label="ZIP progress"
            />
            <div className="space-y-1 text-sm" role="status">
              <p>
                {state.completed.toLocaleString()} of {state.total.toLocaleString()} files · {formatFileSize(state.bytes)}
              </p>
              <p className="truncate text-muted-foreground">{state.currentName || 'Starting…'}</p>
            </div>
          </>
        ) : state.phase === 'done' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
                ZIP ready
              </DialogTitle>
              <DialogDescription>
                {state.fileName} · {state.added.toLocaleString()} {state.added === 1 ? 'file' : 'files'} · {formatFileSize(state.bytes)}
              </DialogDescription>
            </DialogHeader>
            {state.usedDemo ? (
              <p className="rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
                Demo mode: this ZIP contains generated stand-in files, not your stored documents.
              </p>
            ) : null}
            {state.skipped > 0 ? (
              <p className="text-sm text-muted-foreground">
                {state.skipped.toLocaleString()} {state.skipped === 1 ? 'document was' : 'documents were'} left out because no file location is available.
              </p>
            ) : null}
            {state.truncated ? (
              <p className="text-sm text-muted-foreground">
                There are more matching documents than one ZIP collects. Narrow the filters to get the rest.
              </p>
            ) : null}
            <FailureList failures={state.failed} intro="could not be downloaded and are not in the ZIP" />
          </>
        ) : state.phase === 'error' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <TriangleAlert className="size-5 text-destructive" aria-hidden="true" />
                No ZIP was created
              </DialogTitle>
              <DialogDescription role="alert">{state.message}</DialogDescription>
            </DialogHeader>
            <FailureList failures={state.failed} intro="failed" />
          </>
        ) : null}

        <DialogFooter>
          {running ? (
            <Button variant="outline" onClick={onCancel}>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Cancel
            </Button>
          ) : (
            <Button onClick={onClose}>Close</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Header({ title, description }: { title: string; description: string }) {
  return (
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  )
}

function FailureList({ failures, intro }: { failures: ZipFailure[]; intro: string }) {
  if (failures.length === 0) return null
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        {failures.length.toLocaleString()} {failures.length === 1 ? 'file' : 'files'} {intro}:
      </p>
      <ul className="max-h-40 space-y-1 overflow-auto rounded-md border bg-muted/30 p-2 text-xs">
        {failures.slice(0, 50).map((failure, index) => (
          <li key={`${failure.name}-${index}`}>
            <span className="font-medium">{failure.name}</span>
            <span className="text-muted-foreground"> — {failure.reason}</span>
          </li>
        ))}
        {failures.length > 50 ? <li className="text-muted-foreground">…and {failures.length - 50} more</li> : null}
      </ul>
    </div>
  )
}
