import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

/**
 * PDF drawing for the preview, on top of pdf.js (loaded on demand, like the OCR client: it is
 * several hundred KB and only needed when someone opens a PDF).
 *
 * Why not the browser's own PDF viewer in an <iframe>? It is not available everywhere: Android
 * Chrome shows nothing, iOS Safari shows only the first page, and desktop Chrome lays itself out
 * once, at whatever size the frame had at that moment (a modal that is still animating in gives a
 * thin strip). Drawing the pages ourselves, at the width the container really has, behaves the same
 * on every device. Everything stays on this origin: the pdf.js worker is a bundled asset, which
 * the production Content-Security-Policy allows (`worker-src 'self' blob:`).
 */

/** Pixels per CSS pixel are capped: a 3x phone screen would otherwise draw 9x the pixels for little gain. */
const MAX_PIXEL_RATIO = 2
/** Longest side of a drawn page in pixels; bigger canvases fail or exhaust memory on phones. */
const MAX_CANVAS_SIDE = 4096

export type PdfPreviewErrorKind = 'engine' | 'unreadable'

export class PdfPreviewError extends Error {
  readonly kind: PdfPreviewErrorKind
  constructor(kind: PdfPreviewErrorKind, message: string) {
    super(message)
    this.name = 'PdfPreviewError'
    this.kind = kind
  }
}

export interface PdfPageSize {
  /** Page width and height in PDF points (scale 1). Only their ratio matters for layout. */
  width: number
  height: number
}

export interface PdfRender {
  /** Resolves `true` when the page was drawn, `false` when it was cancelled or could not be drawn. */
  done: Promise<boolean>
  cancel: () => void
}

export interface PdfPreviewDocument {
  pageCount: number
  pageSize: (pageNumber: number) => Promise<PdfPageSize>
  /**
   * Draws a page onto `canvas` so that it is `cssWidth` CSS pixels wide. The canvas's own size and
   * `style` are set here. Cancel a render before starting another on the same canvas.
   */
  render: (pageNumber: number, canvas: HTMLCanvasElement, cssWidth: number, pixelRatio: number) => PdfRender
  destroy: () => void
}

const isRenderCancelled = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'RenderingCancelledException'

function wrap(pdf: PDFDocumentProxy, destroyTask: () => void): PdfPreviewDocument {
  return {
    pageCount: pdf.numPages,

    async pageSize(pageNumber) {
      const { width, height } = (await pdf.getPage(pageNumber)).getViewport({ scale: 1 })
      return { width, height }
    },

    render(pageNumber, canvas, cssWidth, pixelRatio) {
      let cancelled = false
      let task: RenderTask | undefined

      const done = (async () => {
        const page = await pdf.getPage(pageNumber)
        if (cancelled) return false
        const base = page.getViewport({ scale: 1 })
        const ratio = Math.min(Math.max(pixelRatio, 1), MAX_PIXEL_RATIO)
        const scale = Math.min((cssWidth / base.width) * ratio, MAX_CANVAS_SIDE / Math.max(base.width, base.height))
        const viewport = page.getViewport({ scale })
        const context = canvas.getContext('2d')
        if (!context) return false

        canvas.width = Math.max(1, Math.ceil(viewport.width))
        canvas.height = Math.max(1, Math.ceil(viewport.height))
        canvas.style.width = `${cssWidth}px`
        canvas.style.height = `${(cssWidth * base.height) / base.width}px`

        task = page.render({ canvas, canvasContext: context, viewport })
        try {
          await task.promise
        } catch (error) {
          if (cancelled || isRenderCancelled(error)) return false
          throw error
        }
        return !cancelled
      })()

      return {
        done,
        cancel: () => {
          cancelled = true
          task?.cancel()
        },
      }
    },

    destroy: destroyTask,
  }
}

/** Opens a PDF held in memory. Rejects with a `PdfPreviewError` (never with a raw pdf.js error). */
export async function openPdfPreview(blob: Blob): Promise<PdfPreviewDocument> {
  let pdfjs: typeof import('pdfjs-dist')
  try {
    pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  } catch {
    throw new PdfPreviewError('engine', 'The PDF viewer could not be started.')
  }

  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  try {
    const pdf = await task.promise
    return wrap(pdf, () => void task.destroy())
  } catch {
    void task.destroy()
    throw new PdfPreviewError('unreadable', 'This PDF could not be shown. It may be damaged or password-protected.')
  }
}
