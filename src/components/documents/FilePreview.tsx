import {
  ExternalLink,
  FileQuestion,
  FlaskConical,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  TriangleAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useLoadedFile } from '@/hooks/useLoadedFile'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import { cn } from '@/lib/utils'
import { UNAVAILABLE_MESSAGE, type FileSource } from '@/services/fileSource'
import { formatFileSize } from '@/utils/file'
import { FileTypeBadge } from './FileTypeBadge'
import { PdfViewer } from './PdfViewer'

interface FilePreviewProps {
  /** Document title, used for the frame's accessible name. */
  title: string
  source: FileSource
  /** Height of the viewing area, as a Tailwind class. */
  heightClassName?: string
  /** Extra sentence for the "unsupported type" message. */
  unsupportedHint?: string
  className?: string
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3] as const

/**
 * Preview surface shared by the details page and the results modal: a slim
 * toolbar (file name, type, size, actions) above a neutral "desk" that holds the
 * document. PDFs are drawn page by page (pdf.js) at the width of the viewing
 * area, so they fit on a phone as well as on a desktop; PDFs and images both get
 * zoom, and every other state (loading, error, unsupported, no file) shares one
 * calm look.
 *
 * Only PDF and raster images are ever rendered inline, decided from the bytes.
 */
export function FilePreview({ title, source, heightClassName = 'h-[70vh] min-h-[26rem]', unsupportedHint, className }: FilePreviewProps) {
  const file = useLoadedFile(source)
  const objectUrl = useObjectUrl(file.data?.blob)
  const frameRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [zoomIndex, setZoomIndex] = useState(2)
  const [naturalWidth, setNaturalWidth] = useState<number>()

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === frameRef.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const loaded = file.data && objectUrl ? file.data : undefined
  const kind = loaded?.kind
  const zoom = ZOOM_STEPS[zoomIndex] ?? 1
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled && (kind === 'pdf' || kind === 'image')

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void frameRef.current?.requestFullscreen?.()
  }

  const fileLabel = loaded?.fileName ?? title
  const meta = loaded ? [loaded.kind === 'pdf' ? 'PDF' : loaded.kind === 'image' ? 'Image' : loaded.mime, formatFileSize(loaded.blob.size)].join(' · ') : undefined

  return (
    <div className={cn('space-y-3', className)}>
      {source.kind === 'demo' ? (
        <p className="flex items-center gap-2 rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
          <FlaskConical className="size-3.5 shrink-0" aria-hidden="true" />
          Demo file: generated in your browser as a stand-in. It is not the document stored on the server.
        </p>
      ) : null}

      <div
        ref={frameRef}
        className={cn('flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm', fullscreen && 'h-screen rounded-none border-0')}
      >
        {/* Wraps: where the name and the actions don't fit side by side (phones, narrow panels), the actions move to a second row. */}
        <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/40 px-3 py-2">
          <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
            <FileTypeBadge kind={kind === 'pdf' || kind === 'image' ? kind : undefined} className="size-8" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] leading-tight font-medium" title={fileLabel}>
                {fileLabel}
              </p>
              {meta ? <p className="truncate text-xs leading-tight text-muted-foreground">{meta}</p> : null}
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {kind === 'image' || kind === 'pdf' ? (
              <div className="mr-1 flex items-center gap-0.5 rounded-lg border bg-background p-0.5" role="group" aria-label="Zoom">
                <ToolButton label="Zoom out" disabled={zoomIndex === 0} onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}>
                  <ZoomOut aria-hidden="true" />
                </ToolButton>
                <span className="w-10 text-center text-xs text-muted-foreground tabular-nums" aria-live="polite">
                  {Math.round(zoom * 100)}%
                </span>
                <ToolButton label="Zoom in" disabled={zoomIndex === ZOOM_STEPS.length - 1} onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}>
                  <ZoomIn aria-hidden="true" />
                </ToolButton>
                <ToolButton label="Reset zoom" disabled={zoomIndex === 2} onClick={() => setZoomIndex(2)}>
                  <RotateCcw aria-hidden="true" />
                </ToolButton>
              </div>
            ) : null}
            {loaded && objectUrl && (kind === 'pdf' || kind === 'image') ? (
              <Button variant="ghost" size="sm" asChild>
                <a href={objectUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" />
                  <span className="hidden sm:inline">Open in new tab</span>
                  <span className="sr-only sm:hidden">Open in new tab</span>
                </a>
              </Button>
            ) : null}
            {canFullscreen ? (
              <ToolButton label={fullscreen ? 'Exit full screen' : 'Full screen'} onClick={toggleFullscreen}>
                {fullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
              </ToolButton>
            ) : null}
          </div>
        </div>

        {/* A definite height (not flex-1) so the frame and the image canvas below can fill it; flex-1 only in full screen. */}
        <div className={cn('relative flex bg-slate-100 dark:bg-slate-900/60', fullscreen ? 'min-h-0 flex-1' : heightClassName)}>
          {source.kind === 'unavailable' ? (
            <Message icon={FileQuestion} title="No file to preview" text={UNAVAILABLE_MESSAGE[source.reason]} />
          ) : file.isPending ? (
            <div role="status" className="m-auto flex flex-col items-center gap-3 text-[13px] text-muted-foreground">
              <span className="flex size-12 items-center justify-center rounded-full bg-background shadow-sm ring-1 ring-border">
                <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              </span>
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
                  <Button variant="outline" size="sm" onClick={() => void file.refetch()}>
                    Try again
                  </Button>
                  {source.kind === 'remote' ? (
                    <Button variant="outline" size="sm" asChild>
                      <a href={source.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink aria-hidden="true" />
                        Open in new tab
                      </a>
                    </Button>
                  ) : null}
                </div>
              }
            />
          ) : loaded && objectUrl ? (
            loaded.kind === 'pdf' ? (
              <PdfViewer blob={loaded.blob} title={title} zoom={zoom} openUrl={objectUrl} />
            ) : loaded.kind === 'image' ? (
              <div className="absolute inset-0 flex overflow-auto p-4 sm:p-6">
                <img
                  src={objectUrl}
                  alt={`Preview of ${title}`}
                  onLoad={(event) => setNaturalWidth(event.currentTarget.naturalWidth)}
                  draggable={false}
                  className="m-auto h-auto max-w-none shrink-0 rounded-md bg-white shadow-md ring-1 ring-black/5"
                  style={{
                    // 100% is the viewing area, so zoom 1 means "fit, but never bigger than the image itself".
                    width: naturalWidth ? `calc(min(100%, ${naturalWidth}px) * ${zoom})` : undefined,
                    maxHeight: zoom === 1 ? '100%' : undefined,
                    objectFit: 'contain',
                  }}
                />
              </div>
            ) : (
              <Message
                icon={FileQuestion}
                title="Preview is not available for this file type"
                text={`${loaded.fileName} (${loaded.mime}, ${formatFileSize(loaded.blob.size)}) can’t be shown here. ${unsupportedHint ?? 'You can still download it.'}`}
              />
            )
          ) : null}
        </div>
      </div>
    </div>
  )
}

function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <Button variant="ghost" size="icon-sm" onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      {children}
    </Button>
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
  action?: ReactNode
}) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className="m-auto flex max-w-sm flex-col items-center gap-3 px-6 py-10 text-center">
      <span
        className={cn(
          'flex size-12 items-center justify-center rounded-full bg-background shadow-sm ring-1',
          tone === 'error' ? 'text-destructive ring-destructive/20' : 'text-muted-foreground ring-border',
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-[13px] text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  )
}
