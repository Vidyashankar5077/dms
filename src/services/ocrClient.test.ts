import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const pdfFile = (name = 'a.pdf') => new File([new TextEncoder().encode('%PDF-1.7\n...')], name, { type: 'application/pdf' })
const pngFile = (name = 'a.png') => new File([PNG], name, { type: 'image/png' })

const m = vi.hoisted(() => ({
  createWorker: vi.fn(),
  terminate: vi.fn(async () => undefined),
  recognize: vi.fn(),
  getDocument: vi.fn(),
  workerOptions: { workerSrc: '' },
}))

vi.mock('tesseract.js', () => ({ createWorker: m.createWorker }))
vi.mock('pdfjs-dist', () => ({ getDocument: m.getDocument, GlobalWorkerOptions: m.workerOptions }))
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/assets/pdf.worker-test.mjs' }))

const page = (text: string) => ({
  getTextContent: async () => ({ items: text ? [{ str: text, hasEOL: true }] : [] }),
  getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
  render: vi.fn(() => ({ promise: Promise.resolve() })),
})

function pdfWith(pages: ReturnType<typeof page>[]) {
  const destroy = vi.fn(async () => undefined)
  m.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages: pages.length, getPage: async (n: number) => pages[n - 1] }),
    destroy,
  })
  return destroy
}

const ocrData = (text: string) => ({
  data: {
    text,
    blocks: [{ paragraphs: [{ lines: [{ words: text.split(/\s+/).map((w) => ({ text: w, confidence: 91 })) }] }] }],
  },
})

async function load() {
  return import('./ocrClient')
}

beforeEach(() => {
  vi.clearAllMocks()
  m.recognize.mockResolvedValue(ocrData('Invoice number 4821 total payable'))
  m.createWorker.mockResolvedValue({ recognize: m.recognize, terminate: m.terminate })
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 4000, height: 2000, close: vi.fn() })))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['png'], { type: 'image/png' })))
})
afterEach(() => vi.unstubAllGlobals())

describe('analyzeFile: guards', () => {
  it('refuses files that are too large before reading them', async () => {
    const { analyzeFile, OCR_LIMITS } = await load()
    const big = new File([PNG], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: OCR_LIMITS.maxFileBytes + 1 })
    await expect(analyzeFile(big)).rejects.toMatchObject({ kind: 'too-large' })
    expect(m.createWorker).not.toHaveBeenCalled()
  })

  it('decides by content: a text file named .png is unsupported', async () => {
    const { analyzeFile } = await load()
    const fake = new File(['hello world, not an image'], 'photo.png', { type: 'image/png' })
    await expect(analyzeFile(fake)).rejects.toMatchObject({ kind: 'unsupported' })
  })

  it('refuses before starting when already cancelled', async () => {
    const { analyzeFile } = await load()
    const c = new AbortController()
    c.abort()
    await expect(analyzeFile(pngFile(), { signal: c.signal })).rejects.toMatchObject({ kind: 'cancelled' })
    expect(m.createWorker).not.toHaveBeenCalled()
  })
})

describe('analyzeFile: images', () => {
  it('recognises with the self-hosted engine and returns word confidences', async () => {
    const { analyzeFile } = await load()
    const progress: number[] = []
    const result = await analyzeFile(pngFile(), { onProgress: (p) => progress.push(p.fraction) })

    const [lang, , options] = m.createWorker.mock.calls[0] as [string, number, Record<string, unknown>]
    expect(lang).toBe('eng')
    expect(options).toMatchObject({
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr/core',
      langPath: '/ocr/lang',
      workerBlobURL: false,
    })
    // No third-party host anywhere in the configuration.
    expect(JSON.stringify(options)).not.toMatch(/https?:/)
    // Word data is requested so low-confidence noise can be dropped.
    expect(m.recognize.mock.calls[0]?.[2]).toMatchObject({ text: true, blocks: true })

    expect(result.method).toBe('image-ocr')
    expect(result.text).toContain('Invoice')
    expect(result.words?.[0]).toEqual({ text: 'Invoice', confidence: 91 })
    expect(m.terminate).toHaveBeenCalledTimes(1)
    expect(progress.at(-1)).toBe(1)
    expect(progress).toEqual([...progress].sort((a, b) => a - b))
  })

  it('down-scales very large images to the pixel cap', async () => {
    const { analyzeFile, OCR_LIMITS } = await load()
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    await analyzeFile(pngFile())
    const canvas = (toBlob.mock.contexts[0] as HTMLCanvasElement)
    expect(Math.max(canvas.width, canvas.height)).toBe(OCR_LIMITS.maxImageSide)
  })

  it('reports an undecodable image as unreadable', async () => {
    const { analyzeFile } = await load()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('bad') }))
    await expect(analyzeFile(pngFile())).rejects.toMatchObject({ kind: 'unreadable' })
  })

  it('reports an engine that cannot start (missing OCR files) and leaves nothing running', async () => {
    const { analyzeFile } = await load()
    m.createWorker.mockRejectedValue(new Error('404 worker.min.js'))
    await expect(analyzeFile(pngFile())).rejects.toMatchObject({ kind: 'engine' })
  })

  it('reports a recognition failure and still shuts the worker down', async () => {
    const { analyzeFile } = await load()
    m.recognize.mockRejectedValue(new Error('wasm crash'))
    await expect(analyzeFile(pngFile())).rejects.toMatchObject({ kind: 'engine' })
    expect(m.terminate).toHaveBeenCalled()
  })

  it('cancels mid-recognition by terminating the worker', async () => {
    const { analyzeFile } = await load()
    const c = new AbortController()
    m.recognize.mockImplementation(() => new Promise((_, reject) => {
      c.signal.addEventListener('abort', () => reject(new Error('terminated')))
    }))
    const job = analyzeFile(pngFile(), { signal: c.signal })
    await vi.waitFor(() => expect(m.recognize).toHaveBeenCalled())
    c.abort()
    await expect(job).rejects.toMatchObject({ kind: 'cancelled' })
    expect(m.terminate).toHaveBeenCalled()
  })
})

describe('analyzeFile: PDFs', () => {
  it('uses the embedded text and never starts the OCR engine', async () => {
    const { analyzeFile } = await load()
    const destroy = pdfWith([page('Employment agreement between the company and the employee, effective from January')])
    const result = await analyzeFile(pdfFile())
    expect(result.method).toBe('pdf-text')
    expect(result.text).toContain('Employment agreement')
    expect(result.words).toBeUndefined()
    expect(m.createWorker).not.toHaveBeenCalled()
    expect(m.workerOptions.workerSrc).toBe('/assets/pdf.worker-test.mjs')
    expect(destroy).toHaveBeenCalled()
  })

  it('renders the first pages of a scanned PDF and recognises them', async () => {
    const { analyzeFile, OCR_LIMITS } = await load()
    const pages = Array.from({ length: 6 }, () => page(''))
    pdfWith(pages)
    const result = await analyzeFile(pdfFile())
    expect(result.method).toBe('pdf-ocr')
    expect(result.pagesRead).toBe(OCR_LIMITS.maxOcrPages)
    expect(result.pagesTotal).toBe(6)
    expect(pages.filter((p) => p.render.mock.calls.length > 0)).toHaveLength(OCR_LIMITS.maxOcrPages)
    expect(m.recognize).toHaveBeenCalledTimes(OCR_LIMITS.maxOcrPages)
    expect(m.terminate).toHaveBeenCalledTimes(OCR_LIMITS.maxOcrPages)
  })

  it('treats a stray watermark as "no text layer"', async () => {
    const { analyzeFile } = await load()
    pdfWith([page('DRAFT')])
    expect((await analyzeFile(pdfFile())).method).toBe('pdf-ocr')
  })

  it('reports a damaged or protected PDF as unreadable', async () => {
    const { analyzeFile } = await load()
    m.getDocument.mockReturnValue({ promise: Promise.reject(new Error('Invalid PDF')), destroy: vi.fn(async () => undefined) })
    await expect(analyzeFile(pdfFile())).rejects.toMatchObject({ kind: 'unreadable' })
  })

  it('reports a PDF reader that cannot load as an engine error', async () => {
    const { analyzeFile } = await load()
    m.getDocument.mockImplementation(() => { throw new Error('boom') })
    await expect(analyzeFile(pdfFile())).rejects.toMatchObject({ kind: 'engine' })
  })
})
