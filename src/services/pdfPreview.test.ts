import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PdfPreviewError, openPdfPreview } from './pdfPreview'

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}))
vi.mock('pdfjs-dist', () => pdfjs)
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/assets/pdf.worker.js' }))

const blob = new Blob(['%PDF-1.7'])
// jsdom's Blob has no arrayBuffer() in every version; the service only needs bytes.
Object.assign(blob, { arrayBuffer: async () => new ArrayBuffer(8) })

function fakePage(width = 600, height = 800) {
  const render = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }))
  return {
    render,
    getViewport: ({ scale }: { scale: number }) => ({ width: width * scale, height: height * scale }),
  }
}

function openWith(page = fakePage()) {
  const destroy = vi.fn()
  pdfjs.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 4, getPage: async () => page }), destroy })
  return { page, destroy }
}

function canvasWithContext() {
  const canvas = document.createElement('canvas')
  vi.spyOn(canvas, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
  return canvas
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('openPdfPreview', () => {
  it('points pdf.js at the bundled worker and reports the page count', async () => {
    openWith()
    const doc = await openPdfPreview(blob)
    expect(doc.pageCount).toBe(4)
    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe('/assets/pdf.worker.js')
  })

  it('turns a pdf.js failure into a friendly error, and releases the task', async () => {
    const destroy = vi.fn()
    pdfjs.getDocument.mockReturnValue({ promise: Promise.reject(new Error('PasswordException')), destroy })
    const error = await openPdfPreview(blob).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(PdfPreviewError)
    expect(error).toMatchObject({ kind: 'unreadable' })
    expect((error as Error).message).toMatch(/damaged or password-protected/)
    expect((error as Error).message).not.toMatch(/PasswordException/)
    expect(destroy).toHaveBeenCalled()
  })

  it('reports the page shape at scale 1', async () => {
    openWith(fakePage(595, 842))
    const doc = await openPdfPreview(blob)
    await expect(doc.pageSize(1)).resolves.toEqual({ width: 595, height: 842 })
  })

  it('destroys the pdf.js task when closed', async () => {
    const { destroy } = openWith()
    const doc = await openPdfPreview(blob)
    doc.destroy()
    expect(destroy).toHaveBeenCalled()
  })
})

describe('PdfPreviewDocument.render', () => {
  it('draws the page so it is the requested CSS width, at the device pixel ratio', async () => {
    const { page } = openWith(fakePage(600, 800))
    const doc = await openPdfPreview(blob)
    const canvas = canvasWithContext()

    await expect(doc.render(1, canvas, 300, 2).done).resolves.toBe(true)
    expect(canvas.style.width).toBe('300px')
    expect(canvas.style.height).toBe('400px')
    expect(canvas.width).toBe(600) // 300 CSS px at 2 pixels per CSS pixel
    expect(canvas.height).toBe(800)
    expect(page.render).toHaveBeenCalledTimes(1)
  })

  it('caps the pixel ratio and the canvas size', async () => {
    openWith(fakePage(600, 800))
    const doc = await openPdfPreview(blob)

    const sharp = canvasWithContext()
    await doc.render(1, sharp, 300, 5).done // a 5x screen is drawn at 2x
    expect(sharp.width).toBe(600)

    const huge = canvasWithContext()
    await doc.render(1, huge, 10_000, 2).done // zoomed far beyond what a canvas can hold
    expect(Math.max(huge.width, huge.height)).toBeLessThanOrEqual(4096)
  })

  it('does not draw when the browser gives no 2D context', async () => {
    const { page } = openWith()
    const doc = await openPdfPreview(blob)
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'getContext').mockReturnValue(null)
    await expect(doc.render(1, canvas, 300, 1).done).resolves.toBe(false)
    expect(page.render).not.toHaveBeenCalled()
  })

  it('a cancelled draw resolves false and never starts', async () => {
    const { page } = openWith()
    const doc = await openPdfPreview(blob)
    const render = doc.render(1, canvasWithContext(), 300, 1)
    render.cancel()
    await expect(render.done).resolves.toBe(false)
    expect(page.render).not.toHaveBeenCalled()
  })

  it('treats pdf.js "rendering cancelled" as a cancel, and rethrows real failures', async () => {
    const page = fakePage()
    page.render.mockReturnValueOnce({
      promise: Promise.reject(Object.assign(new Error('cancelled'), { name: 'RenderingCancelledException' })),
      cancel: vi.fn(),
    })
    openWith(page)
    const doc = await openPdfPreview(blob)
    await expect(doc.render(1, canvasWithContext(), 300, 1).done).resolves.toBe(false)

    page.render.mockReturnValueOnce({ promise: Promise.reject(new Error('corrupt stream')), cancel: vi.fn() })
    await expect(doc.render(1, canvasWithContext(), 300, 1).done).rejects.toThrow('corrupt stream')
  })
})
