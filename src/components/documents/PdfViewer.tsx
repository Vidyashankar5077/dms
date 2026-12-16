import { ExternalLink, Loader2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { openPdfPreview, type PdfPageSize, type PdfPreviewDocument } from '@/services/pdfPreview'

interface PdfViewerProps {
  blob: Blob
  title: string
  /** 1 = pages as wide as the viewing area; 2 = twice as wide (scrolls sideways), and so on. */
  zoom: number
  /** Offered when the PDF cannot be drawn here: the browser may still be able to open it. */
  openUrl?: string
}

/** Pages narrower than this are unreadable; also guards against a not-yet-measured container. */
const MIN_PAGE_WIDTH = 120
/** How far outside the scroll area a page still stays drawn, so scrolling never shows a blank page. */
const PRELOAD_MARGIN = '800px 0px'

/**
 * Draws every page of a PDF, one under another, each as wide as the viewing area (times `zoom`).
 * The width is measured from the real container and re-measured when it changes (rotating a phone,
 * a modal finishing its animation, full screen), so the pages always fit. Only pages near the
 * visible part are drawn; the ones that scroll far away are freed, so a long PDF stays light.
 */
export function PdfViewer({ blob, title, zoom, openUrl }: PdfViewerProps) {
  const [doc, setDoc] = useState<PdfPreviewDocument>()
  const [error, setError] = useState<string>()
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [areaWidth, setAreaWidth] = useState(0)
  const [firstPage, setFirstPage] = useState<PdfPageSize>()

  useEffect(() => {
    let cancelled = false
    let opened: PdfPreviewDocument | undefined
    // oxlint-disable-next-line react/set-state-in-effect
    setDoc(undefined)
    setError(undefined)
    setFirstPage(undefined)
    openPdfPreview(blob)
      .then(async (result) => {
        if (cancelled) return result.destroy()
        opened = result
        setFirstPage(await result.pageSize(1).catch(() => undefined))
        if (!cancelled) setDoc(result)
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'This PDF could not be shown.')
      })
    return () => {
      cancelled = true
      opened?.destroy()
    }
  }, [blob])

  useEffect(() => {
    if (!container) return
    const measure = () => {
      const style = getComputedStyle(container)
      const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
      setAreaWidth(Math.max(0, container.clientWidth - padding))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [container])

  const pageWidth = areaWidth > 0 ? Math.max(MIN_PAGE_WIDTH, Math.floor(areaWidth * zoom)) : 0

  if (error) {
    return (
      <div role="alert" className="m-auto flex max-w-sm flex-col items-center gap-3 px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-background text-destructive shadow-sm ring-1 ring-destructive/20">
          <TriangleAlert className="size-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold">Could not show this PDF</p>
          <p className="text-[13px] text-muted-foreground">{error}</p>
        </div>
        {openUrl ? (
          <Button variant="outline" size="sm" asChild>
            <a href={openUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" />
              Open in new tab
            </a>
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div
      ref={setContainer}
      role="document"
      aria-label={`PDF preview: ${title}`}
      tabIndex={0}
      className="absolute inset-0 overflow-auto bg-slate-100 p-2 sm:p-4 dark:bg-slate-900/60"
    >
      {doc && pageWidth > 0 ? (
        <div className="mx-auto flex w-max min-w-full flex-col items-center gap-3">
          {Array.from({ length: doc.pageCount }, (_, index) => (
            <PdfPage key={index} doc={doc} pageNumber={index + 1} width={pageWidth} fallback={firstPage} root={container} />
          ))}
        </div>
      ) : (
        <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[13px] text-muted-foreground">
          <span className="flex size-12 items-center justify-center rounded-full bg-background shadow-sm ring-1 ring-border">
            <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
          </span>
          Preparing the PDF…
        </div>
      )}
    </div>
  )
}

interface PdfPageProps {
  doc: PdfPreviewDocument
  pageNumber: number
  width: number
  /** The first page's size, used for the placeholder until this page's own size is known. */
  fallback: PdfPageSize | undefined
  root: HTMLElement | null
}

function PdfPage({ doc, pageNumber, width, fallback, root }: PdfPageProps) {
  const [wrapper, setWrapper] = useState<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(false)
  const [size, setSize] = useState<PdfPageSize>()
  const [failed, setFailed] = useState(false)

  // Draw only while the page is near the visible part of the scroll area.
  useEffect(() => {
    if (!wrapper) return
    if (typeof IntersectionObserver === 'undefined') {
      // oxlint-disable-next-line react/set-state-in-effect
      setNear(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry?.isIntersecting ?? false), {
      root,
      rootMargin: PRELOAD_MARGIN,
    })
    observer.observe(wrapper)
    return () => observer.disconnect()
  }, [wrapper, root])

  useEffect(() => {
    if (!near) return
    let cancelled = false
    doc
      .pageSize(pageNumber)
      .then((result) => !cancelled && setSize(result))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [near, doc, pageNumber])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (!near) {
      // Far from the screen: give the pixels back. The wrapper keeps the page's height.
      canvas.width = 0
      canvas.height = 0
      return
    }
    // oxlint-disable-next-line react/set-state-in-effect
    setFailed(false)
    const render = doc.render(pageNumber, canvas, width, window.devicePixelRatio || 1)
    render.done.catch(() => setFailed(true))
    return () => render.cancel()
  }, [near, doc, pageNumber, width])

  const reference = size ?? fallback
  const height = reference ? Math.round((width * reference.height) / reference.width) : Math.round(width * 1.414)

  return (
    <div ref={setWrapper} className="relative shrink-0 bg-white shadow-md ring-1 ring-black/5" style={{ width, height }}>
      <canvas ref={canvasRef} role="img" aria-label={`Page ${pageNumber} of ${doc.pageCount}`} className="block" />
      {failed ? (
        <p role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-center text-[13px] text-muted-foreground">
          Page {pageNumber} could not be drawn.
        </p>
      ) : null}
    </div>
  )
}
