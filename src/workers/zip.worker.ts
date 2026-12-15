import { createDemoFile } from '@/demo/demoFiles'
import {
  FileAccessError,
  httpFileError,
  isAbortError,
  toFileAccessError,
} from '@/services/fileErrors'
import { buildZip, ZipLimitError } from './zipCore'
import type { ZipInput, ZipWorkerEvent, ZipWorkerRequest } from './zipProtocol'

/**
 * Native Web Worker that fetches the files and builds the ZIP, so a large
 * collection never blocks the page. Fetching also happens here: file bytes
 * stream straight into the archive without passing through the main thread.
 *
 * Typed through a small local interface because the project compiles against
 * the DOM lib, where `self` is a Window.
 */
const scope = self as unknown as {
  postMessage: (message: ZipWorkerEvent) => void
  onmessage: ((event: MessageEvent<ZipWorkerRequest>) => void) | null
}

const post = (event: ZipWorkerEvent) => scope.postMessage(event)

async function* streamChunks(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      yield value
    }
  } finally {
    reader.cancel().catch(() => {})
  }
}

async function* single(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes
}

/** Defence in depth: the page already validated the inputs, but this worker never fetches a non-http(s) URL. */
function assertHttpUrl(url: string): void {
  let protocol: string
  try {
    protocol = new URL(url).protocol
  } catch {
    throw new FileAccessError('http', 'The file location is not a valid address.')
  }
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new FileAccessError('http', 'Only http(s) file locations can be added to a ZIP.')
  }
}

async function read(input: ZipInput, signal: AbortSignal | undefined): Promise<AsyncIterable<Uint8Array>> {
  if (input.source.kind === 'demo') return single(createDemoFile(input.source.spec).bytes)
  assertHttpUrl(input.source.url)

  let response: Response
  try {
    // No credentials: the file host is a different origin and its auth is unverified.
    response = await fetch(input.source.url, { signal, credentials: 'omit' })
  } catch (error) {
    throw toFileAccessError(error)
  }
  if (!response.ok) throw httpFileError(response.status)
  return response.body ? streamChunks(response.body) : single(new Uint8Array(await response.arrayBuffer()))
}

let running = false

/** What the user can be told about a failure; anything unexpected gets the generic text. */
function describeFailure(error: unknown): { code: 'too-large' | 'failed'; message: string } {
  if (error instanceof ZipLimitError || error instanceof FileAccessError) {
    return { code: error instanceof ZipLimitError ? 'too-large' : 'failed', message: error.message }
  }
  // Allocating the final archive can exhaust memory; that is a size problem, not a bug.
  if (error instanceof RangeError || (error instanceof DOMException && error.name === 'QuotaExceededError')) {
    return { code: 'too-large', message: 'The browser ran out of memory building this ZIP. Try fewer files.' }
  }
  return { code: 'failed', message: 'The ZIP could not be created.' }
}

// A bug or an unhandled rejection inside the worker must reach the page as a
// message, not vanish: the page would otherwise wait until the stall timeout.
const scopeEvents = self as unknown as {
  addEventListener: (type: 'error' | 'unhandledrejection', listener: () => void) => void
}
const reportCrash = () =>
  post({ type: 'error', code: 'failed', message: 'The ZIP worker hit an unexpected error.', failed: [] })
scopeEvents.addEventListener('error', reportCrash)
scopeEvents.addEventListener('unhandledrejection', reportCrash)

scope.onmessage = async (event) => {
  if (event.data?.type !== 'start') return
  if (running) return // one job per worker; the page starts a fresh worker for each ZIP
  running = true
  const controller = new AbortController()
  const { inputs } = event.data

  try {
    const result = await buildZip(inputs, {
      read,
      signal: controller.signal,
      onProgress: (progress) => post({ type: 'progress', ...progress }),
    })

    if (result.added === 0) {
      post({
        type: 'error',
        code: 'empty',
        message:
          inputs.length === 0
            ? 'There are no files to add to the ZIP.'
            : 'None of the files could be downloaded, so no ZIP was created.',
        failed: result.failed,
      })
      return
    }

    post({
      type: 'done',
      blob: new Blob(result.chunks as BlobPart[], { type: 'application/zip' }),
      added: result.added,
      failed: result.failed,
      bytes: result.bytes,
      inWorker: typeof document === 'undefined',
    })
  } catch (error) {
    if (isAbortError(error)) return // the page terminated or cancelled us; nothing to report
    post({ type: 'error', ...describeFailure(error), failed: [] })
  }
}
