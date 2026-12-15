/**
 * Text recognition for the upload form's "Suggest tags" feature.
 *
 * - Images are recognised by Tesseract.js, which runs in its own Web Worker. The engine, the WebAssembly
 *   core and the English language data are served from this site (public/ocr), never from a CDN.
 * - PDFs: the embedded text is read first (instant, exact). Scanned PDFs, which have no text, have their
 *   first pages rendered to an image with pdf.js and recognised the same way.
 * - Everything happens in the browser. The file is not sent anywhere.
 *
 * Tesseract.js and pdf.js are large, so both are loaded on demand and never reach the main bundle.
 */
import type { OcrWord } from '@/lib/tagSuggestions'
import { sniffFileKind } from '@/utils/file'

export const OCR_LIMITS = {
  /** Larger files are not analysed: decoding them would freeze small devices. */
  maxFileBytes: 20 * 1024 * 1024,
  /** Longest side, in pixels, of the bitmap handed to the recogniser. */
  maxImageSide: 3000,
  /** Scanned PDFs: how many pages are rendered and recognised. */
  maxOcrPages: 3,
  /** Text-layer PDFs: how many pages are read. */
  maxTextPages: 10,
  /** A text layer shorter than this is treated as "no text" (a scan with a stray watermark, say). */
  minTextLayerChars: 40,
  /** Render scale for scanned PDF pages (1 = 72 dpi). */
  pdfScale: 2,
} as const

const OCR_BASE = '/ocr'

export type AnalysisMethod = 'image-ocr' | 'pdf-text' | 'pdf-ocr'

export interface AnalysisProgress {
  /** 0..1 across the whole job. */
  fraction: number
  label: string
}

export interface AnalysisResult {
  text: string
  /** Word-level confidences, when the text came from recognition. */
  words?: OcrWord[]
  method: AnalysisMethod
  pagesRead: number
  pagesTotal: number
}

export type AnalysisErrorKind = 'unsupported' | 'too-large' | 'unreadable' | 'engine' | 'cancelled'

export class AnalysisError extends Error {
  readonly kind: AnalysisErrorKind
  constructor(kind: AnalysisErrorKind, message: string) {
    super(message)
    this.name = 'AnalysisError'
    this.kind = kind
  }
}

export interface AnalyzeOptions {
  signal?: AbortSignal
  onProgress?: (progress: AnalysisProgress) => void
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new AnalysisError('cancelled', 'Cancelled.')
}

/** A bitmap the recogniser can read: decoded, down-scaled, flattened onto white and re-encoded as PNG. */
async function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be prepared.'))), 'image/png')
  })
}

async function decodeImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new AnalysisError('unreadable', 'This image could not be read. It may be damaged.')
  }
  try {
    const scale = Math.min(1, OCR_LIMITS.maxImageSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new AnalysisError('engine', 'Image processing is not available in this browser.')
    ctx.fillStyle = '#fff' // transparent PNGs would otherwise recognise as black
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await canvasToPng(canvas)
  } finally {
    bitmap.close()
  }
}

interface Recogniser {
  recognise(image: Blob | HTMLCanvasElement, onFraction: (fraction: number) => void): Promise<{ text: string; words: OcrWord[] }>
  terminate(): Promise<void>
}

/** Starts the Tesseract worker. Throws an `engine` error if the self-hosted files cannot be loaded. */
async function startRecogniser(onLoading: (fraction: number) => void): Promise<Recogniser> {
  let loadFraction = 0
  let onFraction: (f: number) => void = () => {}
  try {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('eng', 1, {
      workerPath: `${OCR_BASE}/worker.min.js`,
      corePath: `${OCR_BASE}/core`,
      langPath: `${OCR_BASE}/lang`,
      workerBlobURL: false, // load the worker from our own origin, not a blob: URL
      cacheMethod: 'none',
      logger: (m) => {
        if (m.status === 'recognizing text') onFraction(m.progress)
        else {
          loadFraction = Math.max(loadFraction, m.progress)
          onLoading(loadFraction)
        }
      },
    })
    return {
      async recognise(image, report) {
        onFraction = report
        const { data } = await worker.recognize(image, {}, { text: true, blocks: true })
        const words: OcrWord[] = []
        for (const block of data.blocks ?? [])
          for (const paragraph of block.paragraphs)
            for (const line of paragraph.lines)
              for (const word of line.words) words.push({ text: word.text, confidence: word.confidence })
        return { text: data.text, words }
      },
      async terminate() {
        await worker.terminate()
      },
    }
  } catch {
    throw new AnalysisError('engine', 'The text recognition engine could not be started. Check your connection and try again.')
  }
}

async function recogniseOne(
  image: Blob | HTMLCanvasElement,
  options: AnalyzeOptions,
  label: string,
  fromFraction: number,
  toFraction: number,
) {
  const { signal, onProgress } = options
  throwIfAborted(signal)
  onProgress?.({ fraction: fromFraction, label: 'Loading the recognition engine…' })
  const recogniser = await startRecogniser((f) =>
    onProgress?.({ fraction: fromFraction + (toFraction - fromFraction) * 0.3 * f, label: 'Loading the recognition engine…' }),
  )
  const abort = () => void recogniser.terminate()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    throwIfAborted(signal)
    const result = await recogniser.recognise(image, (f) =>
      onProgress?.({ fraction: fromFraction + (toFraction - fromFraction) * (0.3 + 0.7 * f), label }),
    )
    throwIfAborted(signal)
    return result
  } catch (error) {
    if (signal?.aborted) throw new AnalysisError('cancelled', 'Cancelled.')
    if (error instanceof AnalysisError) throw error
    throw new AnalysisError('engine', 'Text recognition failed.')
  } finally {
    signal?.removeEventListener('abort', abort)
    await recogniser.terminate().catch(() => undefined)
  }
}

async function analyzeImage(file: File, options: AnalyzeOptions): Promise<AnalysisResult> {
  options.onProgress?.({ fraction: 0.02, label: 'Preparing the image…' })
  const png = await decodeImage(file)
  throwIfAborted(options.signal)
  const { text, words } = await recogniseOne(png, options, 'Reading the text…', 0.05, 1)
  return { text, words, method: 'image-ocr', pagesRead: 1, pagesTotal: 1 }
}

async function analyzePdf(file: File, options: AnalyzeOptions): Promise<AnalysisResult> {
  const { signal, onProgress } = options
  onProgress?.({ fraction: 0.02, label: 'Opening the PDF…' })
  let pdfjs: typeof import('pdfjs-dist')
  try {
    pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  } catch {
    throw new AnalysisError('engine', 'The PDF reader could not be started.')
  }

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  signal?.addEventListener('abort', () => void task.destroy(), { once: true })
  let pdf: Awaited<typeof task.promise>
  try {
    pdf = await task.promise
  } catch {
    if (signal?.aborted) throw new AnalysisError('cancelled', 'Cancelled.')
    throw new AnalysisError('unreadable', 'This PDF could not be read. It may be damaged or password-protected.')
  }

  try {
    const total = pdf.numPages

    // 1. The text layer: exact, instant, and works for every language the PDF was written in.
    const textPages = Math.min(total, OCR_LIMITS.maxTextPages)
    const parts: string[] = []
    for (let n = 1; n <= textPages; n++) {
      throwIfAborted(signal)
      const page = await pdf.getPage(n)
      const content = await page.getTextContent()
      let pageText = ''
      for (const item of content.items) {
        if ('str' in item) pageText += item.str + (item.hasEOL ? '\n' : ' ')
      }
      parts.push(pageText)
      onProgress?.({ fraction: 0.05 + 0.15 * (n / textPages), label: 'Reading the PDF text…' })
    }
    const embedded = parts.join('\n').trim()
    if (embedded.replace(/\s/g, '').length >= OCR_LIMITS.minTextLayerChars) {
      return { text: embedded, method: 'pdf-text', pagesRead: textPages, pagesTotal: total }
    }

    // 2. A scan: draw the first pages onto canvases and recognise them.
    const pages = Math.min(total, OCR_LIMITS.maxOcrPages)
    const texts: string[] = []
    const words: OcrWord[] = []
    for (let n = 1; n <= pages; n++) {
      throwIfAborted(signal)
      const page = await pdf.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(OCR_LIMITS.pdfScale, OCR_LIMITS.maxImageSide / Math.max(base.width, base.height))
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(viewport.width))
      canvas.height = Math.max(1, Math.ceil(viewport.height))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new AnalysisError('engine', 'Image processing is not available in this browser.')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      onProgress?.({ fraction: 0.2 + 0.8 * ((n - 1) / pages), label: `Rendering page ${n} of ${pages}…` })
      await page.render({ canvas, canvasContext: ctx, viewport }).promise
      const from = 0.2 + 0.8 * ((n - 1) / pages)
      const to = 0.2 + 0.8 * (n / pages)
      const result = await recogniseOne(canvas, options, `Reading page ${n} of ${pages}…`, from, to)
      texts.push(result.text)
      words.push(...result.words)
    }
    return { text: texts.join('\n'), words, method: 'pdf-ocr', pagesRead: pages, pagesTotal: total }
  } finally {
    void task.destroy()
  }
}

/** Reads `file` and returns the text found in it. Rejects with an `AnalysisError`. */
export async function analyzeFile(file: File, options: AnalyzeOptions = {}): Promise<AnalysisResult> {
  if (file.size > OCR_LIMITS.maxFileBytes) {
    throw new AnalysisError('too-large', 'This file is too large to analyse here. You can still enter tags by hand.')
  }
  // Decide by content, not by the file name or the type the browser guessed.
  const kind = await sniffFileKind(file)
  if (kind === null) throw new AnalysisError('unsupported', 'Only PDF and image files can be analysed.')
  throwIfAborted(options.signal)
  try {
    const result = kind === 'pdf' ? await analyzePdf(file, options) : await analyzeImage(file, options)
    options.onProgress?.({ fraction: 1, label: 'Done' })
    return result
  } catch (error) {
    if (error instanceof AnalysisError) throw error
    if (options.signal?.aborted) throw new AnalysisError('cancelled', 'Cancelled.')
    throw new AnalysisError('engine', 'The file could not be analysed.')
  }
}
