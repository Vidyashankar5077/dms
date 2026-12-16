import { ChevronLeft, ChevronRight, Download, Loader2 } from 'lucide-react'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { rowTitle, type FileSource } from '@/services/fileSource'
import { formatDocumentDate } from '@/utils/date'
import { FilePreview } from './FilePreview'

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

  const title = row ? rowTitle(row) : ''
  const details = row
    ? [row.majorHead && row.minorHead ? `${row.majorHead} › ${row.minorHead}` : (row.majorHead ?? row.minorHead), row.documentDate ? formatDocumentDate(row.documentDate) : undefined]
        .filter(Boolean)
        .join(' · ')
    : ''

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92vh] w-[95vw] flex-col gap-4 overflow-y-auto sm:max-w-5xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="truncate">{title}</DialogTitle>
          <DialogDescription>
            {details || 'Document preview'}
            {position ? ` · ${position.index} of ${position.count} on this page` : ''}
          </DialogDescription>
        </DialogHeader>

        {source ? (
          <FilePreview
            title={title}
            source={source}
            heightClassName="h-[58vh] min-h-72"
            unsupportedHint="Only PDF and image files can be previewed. You can still download it."
          />
        ) : null}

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
