import { ChevronLeft, ChevronRight, Download, ExternalLink, FileQuestion, FlaskConical, Loader2, TriangleAlert } from 'lucide-react'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLoadedFile } from '@/hooks/useLoadedFile'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import { UNAVAILABLE_MESSAGE, rowTitle, type FileSource } from '@/services/fileSource'
import { formatDocumentDate } from '@/utils/date'
import { formatFileSize } from '@/utils/file'

interface DocumentPreviewDialogProps {
  row: DocumentRecord | null
  source: FileSource | null
  /** 1-based position of the row among the page's rows, for the "n of m" label and the arrows. */
  position: { index: number; count: number } | null
  onClose: () => void
  onPrevious: () => void
  onNext: () => void
  onDownload: () => void
  downloading: boolean
}

/**
 * Modal preview. PDFs use the browser's own PDF viewer in a frame; images use
 * an <img>; anything else gets an explicit "not supported" message with a
 * download option. What is rendered is decided from the file's bytes, never
 * from its name or the server's Content-Type, and only PDF and raster images
 * are ever shown inline (never SVG or HTML).
 */
export function DocumentPreviewDialog({
  row,
  source,
  position,
  onClose,
  onPrevious,
  onNext,
  onDownload,
  downloading,
}: DocumentPreviewDialogProps) {
  const open = row !== null && source !== null
  const file = useLoadedFile(open ? source : null)
  const objectUrl = useObjectUrl(file.data?.blob)

  const title = row ? rowTitle(row) : ''
  const details = row
    ? [row.majorHead && row.minorHead ? `${row.majorHead} › ${row.minorHead}` : (row.majorHead ?? row.minorHead), row.documentDate ? formatDocumentDate(row.documentDate) : undefined]
        .filter(Boolean)
        .join(' · ')
    : ''

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92vh] w-[95vw] flex-col gap-4 sm:max-w-5xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="truncate">{title}</DialogTitle>
          <DialogDescription>
            {details || 'Document preview'}
            {position ? ` · ${position.index} of ${position.count} on this page` : ''}
          </DialogDescription>
        </DialogHeader>

        {source?.kind === 'demo' ? (
          <p className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
            <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
            Demo file: generated in your browser as a stand-in. It is not the document stored on the server.
          </p>
        ) : null}

        <div className="flex min-h-72 flex-1 items-center justify-center overflow-auto rounded-md border bg-muted/30">
          {source?.kind === 'unavailable' ? (
            <Message icon={FileQuestion} title="No file to preview" text={UNAVAILABLE_MESSAGE[source.reason]} />
          ) : file.isPending ? (
            <div role="status" className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-6 animate-spin" aria-hidden="true" />
              Loading document…
            </div>
          ) : file.isError ? (
            <Message
              icon={TriangleAlert}
              tone="error"
              title="Could not load the document"
              text={file.error.message}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="outline" onClick={() => void file.refetch()}>
                    Try again
                  </Button>
                  {source?.kind === 'remote' ? (
                    <Button variant="outline" asChild>
                      <a href={source.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink aria-hidden="true" />
                        Open in new tab
                      </a>
                    </Button>
                  ) : null}
                </div>
              }
            />
          ) : file.data && objectUrl ? (
            file.data.kind === 'pdf' ? (
              <iframe
                title={`PDF preview: ${title}`}
                src={objectUrl}
                className="h-[62vh] w-full bg-background"
              />
            ) : file.data.kind === 'image' ? (
              <img
                src={objectUrl}
                alt={`Preview of ${title}`}
                className="max-h-[62vh] max-w-full object-contain"
              />
            ) : (
              <Message
                icon={FileQuestion}
                title="Preview is not available for this file type"
                text={`${file.data.fileName} (${file.data.mime}, ${formatFileSize(file.data.blob.size)}) can’t be shown here. Only PDF and image files can be previewed. You can still download it.`}
              />
            )
          ) : null}
        </div>

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onPrevious} disabled={!position || position.index <= 1}>
              <ChevronLeft aria-hidden="true" />
              Previous
            </Button>
            <Button variant="outline" size="sm" onClick={onNext} disabled={!position || position.index >= position.count}>
              Next
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <div className="flex gap-2">
            {file.data?.kind === 'pdf' && objectUrl ? (
              <Button variant="ghost" size="sm" asChild>
                <a href={objectUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" />
                  Open in new tab
                </a>
              </Button>
            ) : null}
            <Button onClick={onDownload} disabled={source?.kind === 'unavailable' || downloading}>
              {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
              Download
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Message({
  icon: Icon,
  title,
  text,
  tone,
  action,
}: {
  icon: typeof FileQuestion
  title: string
  text: string
  tone?: 'error'
  action?: React.ReactNode
}) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className="flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center">
      <Icon className={tone === 'error' ? 'size-8 text-destructive' : 'size-8 text-muted-foreground'} aria-hidden="true" />
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  )
}
