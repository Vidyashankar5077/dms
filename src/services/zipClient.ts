import { validateZipInputs } from '@/schemas/zip'
import type { ZipFailure, ZipInput, ZipProgress, ZipWorkerEvent, ZipWorkerRequest } from '@/workers/zipProtocol'

export interface ZipOutcome {
  blob: Blob
  added: number
  failed: ZipFailure[]
  bytes: number
  /** True when the worker confirmed it ran without a `document` (i.e. off the main thread). */
  inWorker: boolean
}

export class ZipJobError extends Error {
  readonly code: 'empty' | 'too-large' | 'failed'
  readonly failed: ZipFailure[]

  constructor(code: 'empty' | 'too-large' | 'failed', message: string, failed: ZipFailure[]) {
    super(message)
    this.name = 'ZipJobError'
    this.code = code
    this.failed = failed
  }
}

export interface ZipJob {
  done: Promise<ZipOutcome>
  /** Stops the worker immediately; `done` rejects with an AbortError. */
  cancel: () => void
}

/**
 * The worker reports progress at least every ~100 ms while bytes flow. If it
 * says nothing for this long, a download has hung (no response, no error) and
 * the job is abandoned instead of waiting forever.
 */
export const ZIP_STALL_TIMEOUT_MS = 90_000

export interface ZipJobOptions {
  stallTimeoutMs?: number
  /**
   * Creates the worker. Defaults to the real module worker; injectable so the
   * error handling can be tested without a browser.
   */
  createWorker?: () => Worker
}

/** The real worker. Kept as a literal `new Worker(new URL(...))` so the bundler emits it as a separate chunk. */
const createZipWorker = () => {
  if (typeof Worker === 'undefined') throw new Error('Web Workers are not available')
  return new Worker(new URL('../workers/zip.worker.ts', import.meta.url), { type: 'module' })
}

function failedJob(error: ZipJobError): ZipJob {
  const done = Promise.reject(error)
  done.catch(() => {}) // the caller handles it; avoid an "unhandled rejection" if it is slow to attach
  return { done, cancel: () => {} }
}

/**
 * Starts a ZIP in a fresh native Web Worker. fflate is bundled into the worker
 * chunk only, never into the page, so no compression can run on the main thread.
 *
 * Every way the worker can go wrong ends in a typed `ZipJobError` (never a hang
 * and never an uncaught exception):
 *  - invalid input, or no Worker support / a blocked worker script
 *  - the worker crashing (`error`, `messageerror`)
 *  - the worker reporting a failure (empty, too large, other)
 *  - the worker going silent (stall watchdog)
 */
export function startZipJob(
  rawInputs: ZipInput[],
  onProgress: (progress: ZipProgress) => void,
  { stallTimeoutMs = ZIP_STALL_TIMEOUT_MS, createWorker = createZipWorker }: ZipJobOptions = {},
): ZipJob {
  let inputs: ZipInput[]
  try {
    inputs = validateZipInputs(rawInputs)
  } catch {
    return failedJob(new ZipJobError('failed', 'Some of the files cannot be added to a ZIP (invalid file location).', []))
  }

  let worker: Worker
  try {
    worker = createWorker()
  } catch {
    return failedJob(new ZipJobError('failed', 'This browser cannot create ZIP files in the background.', []))
  }

  let settled = false
  let watchdog: ReturnType<typeof setTimeout> | undefined
  let settle: { resolve: (o: ZipOutcome) => void; reject: (e: unknown) => void } | undefined
  const done = new Promise<ZipOutcome>((resolve, reject) => {
    settle = { resolve, reject }
  })

  /** Ends the job exactly once: stops the timer and the worker, then resolves or rejects. */
  const end = (finish: () => void) => {
    if (settled) return
    settled = true
    clearTimeout(watchdog)
    worker.terminate()
    finish()
  }

  const armWatchdog = () => {
    clearTimeout(watchdog)
    watchdog = setTimeout(
      () =>
        end(() =>
          settle?.reject(
            new ZipJobError('failed', 'The ZIP stopped making progress (a file download seems to be stuck).', []),
          ),
        ),
      stallTimeoutMs,
    )
  }

  worker.onmessage = (event: MessageEvent<ZipWorkerEvent>) => {
    const message = event.data
    if (message.type === 'progress') {
      armWatchdog()
      onProgress({
        completed: message.completed,
        total: message.total,
        currentName: message.currentName,
        bytes: message.bytes,
      })
    } else if (message.type === 'done') {
      end(() => settle?.resolve(message))
    } else {
      end(() => settle?.reject(new ZipJobError(message.code, message.message, message.failed)))
    }
  }
  worker.onerror = (event) => {
    // The default action would also log the error to the console; this is handled here.
    event.preventDefault?.()
    end(() => settle?.reject(new ZipJobError('failed', 'The ZIP worker stopped unexpectedly.', [])))
  }
  worker.onmessageerror = () =>
    end(() => settle?.reject(new ZipJobError('failed', 'The ZIP worker sent a result that could not be read.', [])))

  armWatchdog()
  try {
    worker.postMessage({ type: 'start', inputs } satisfies ZipWorkerRequest)
  } catch {
    end(() => settle?.reject(new ZipJobError('failed', 'The files could not be handed to the ZIP worker.', [])))
  }

  return {
    done,
    cancel: () =>
      end(() => {
        const error = new Error('The ZIP was cancelled.')
        error.name = 'AbortError'
        settle?.reject(error)
      }),
  }
}
