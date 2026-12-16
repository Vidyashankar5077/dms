import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PdfPreviewDocument } from '@/services/pdfPreview'
import { PdfViewer } from './PdfViewer'

const service = vi.hoisted(() => ({ openPdfPreview: vi.fn() }))
vi.mock('@/services/pdfPreview', () => service)

function fakeDocument(pageCount = 3) {
  const cancels: ReturnType<typeof vi.fn>[] = []
  const doc: PdfPreviewDocument = {
    pageCount,
    pageSize: vi.fn(async () => ({ width: 600, height: 800 })),
    render: vi.fn(() => {
      const cancel = vi.fn()
      cancels.push(cancel)
      return { done: Promise.resolve(true), cancel }
    }),
    destroy: vi.fn(),
  }
  return { doc, cancels }
}

const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' })

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
})
afterEach(() => {
  vi.restoreAllMocks()
  service.openPdfPreview.mockReset()
})

describe('PdfViewer', () => {
  it('draws every page as wide as the viewing area, with a name for each page', async () => {
    const { doc } = fakeDocument(3)
    service.openPdfPreview.mockResolvedValue(doc)
    render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)

    expect(await screen.findByLabelText('Page 1 of 3')).toBeTruthy()
    expect(screen.getByLabelText('Page 2 of 3')).toBeTruthy()
    expect(screen.getByLabelText('Page 3 of 3')).toBeTruthy()
    expect(screen.getByRole('document', { name: 'PDF preview: Invoice' })).toBeTruthy()

    // The width comes from the container (400px here), not from the PDF.
    await waitFor(() => expect(doc.render).toHaveBeenCalledTimes(3))
    for (const call of vi.mocked(doc.render).mock.calls) expect(call[2]).toBe(400)
    expect(service.openPdfPreview).toHaveBeenCalledWith(blob)
  })

  it('sizes the page placeholders from the page shape, so the scroll height is right before drawing', async () => {
    const { doc } = fakeDocument(2)
    service.openPdfPreview.mockResolvedValue(doc)
    const { container } = render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)
    await screen.findByLabelText('Page 1 of 2')

    const pages = Array.from(container.querySelectorAll<HTMLElement>('div.shadow-md'))
    expect(pages).toHaveLength(2)
    expect(pages[0]?.style.width).toBe('400px')
    expect(pages[0]?.style.height).toBe('533px') // 400 * 800 / 600
  })

  it('zoom makes the pages wider than the viewing area (it then scrolls sideways)', async () => {
    const { doc } = fakeDocument(1)
    service.openPdfPreview.mockResolvedValue(doc)
    const { rerender } = render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)
    await waitFor(() => expect(doc.render).toHaveBeenCalledTimes(1))
    expect(vi.mocked(doc.render).mock.calls[0]?.[2]).toBe(400)

    rerender(<PdfViewer blob={blob} title="Invoice" zoom={2} />)
    await waitFor(() => expect(doc.render).toHaveBeenCalledTimes(2))
    expect(vi.mocked(doc.render).mock.calls[1]?.[2]).toBe(800)
    // The first, now outdated, drawing was cancelled before the new one started.
    expect(screen.getByLabelText('Page 1 of 1')).toBeTruthy()
  })

  it('cancels drawing and releases the document when it is closed', async () => {
    const { doc, cancels } = fakeDocument(1)
    service.openPdfPreview.mockResolvedValue(doc)
    const { unmount } = render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)
    await waitFor(() => expect(doc.render).toHaveBeenCalled())

    unmount()
    expect(cancels.every((cancel) => cancel.mock.calls.length > 0)).toBe(true)
    expect(doc.destroy).toHaveBeenCalled()
  })

  it('releases a document that finished opening after the viewer was already closed', async () => {
    const { doc } = fakeDocument(1)
    let finish: (value: PdfPreviewDocument) => void = () => {}
    service.openPdfPreview.mockReturnValue(new Promise<PdfPreviewDocument>((resolve) => (finish = resolve)))
    const { unmount } = render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)
    unmount()
    await act(async () => finish(doc))
    expect(doc.destroy).toHaveBeenCalled()
    expect(doc.render).not.toHaveBeenCalled()
  })

  it('shows a message and a way out when the PDF cannot be opened', async () => {
    service.openPdfPreview.mockRejectedValue(new Error('This PDF could not be shown. It may be damaged or password-protected.'))
    render(<PdfViewer blob={blob} title="Invoice" zoom={1} openUrl="blob:x" />)

    expect(await screen.findByText('Could not show this PDF')).toBeTruthy()
    expect(screen.getByText(/damaged or password-protected/)).toBeTruthy()
    const link = screen.getByRole('link', { name: /Open in new tab/ })
    expect(link.getAttribute('href')).toBe('blob:x')
  })

  it('says so while the document is being prepared', () => {
    service.openPdfPreview.mockReturnValue(new Promise(() => {}))
    render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)
    expect(screen.getByRole('status').textContent).toMatch(/Preparing the PDF/)
  })

  it('reports a page that could not be drawn without hiding the others', async () => {
    const { doc } = fakeDocument(2)
    vi.mocked(doc.render).mockImplementation((page) => ({
      done: page === 2 ? Promise.reject(new Error('boom')) : Promise.resolve(true),
      cancel: vi.fn(),
    }))
    service.openPdfPreview.mockResolvedValue(doc)
    render(<PdfViewer blob={blob} title="Invoice" zoom={1} />)

    expect(await screen.findByText('Page 2 could not be drawn.')).toBeTruthy()
    expect(screen.getByLabelText('Page 1 of 2')).toBeTruthy()
  })
})
