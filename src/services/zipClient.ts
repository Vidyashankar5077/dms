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
 * Starts a ZIP in a fresh native Web Worker. fflate is bundled into the worker
 * chunk only, never into the page, so no compression can run on the main thread.
 */
export function startZipJob(inputs: ZipInput[], onProgress: (progress: ZipProgress) => void): ZipJob {
  const worker = new Worker(new URL('../workers/zip.worker.ts', import.meta.url), { type: 'module' })
  let settle: { resolve: (o: ZipOutcome) => void; reject: (e: unknown) => void } | undefined

  const done = new Promise<ZipOutcome>((resolve, reject) => {
    settle = { resolve, reject }
  })

  const finish = () => worker.terminate()

  worker.onmessage = (event: MessageEvent<ZipWorkerEvent>) => {
    const message = event.data
    if (message.type === 'progress') {
      onProgress({
        completed: message.completed,
        total: message.total,
        currentName: message.currentName,
        bytes: message.bytes,
      })
    } else if (message.type === 'done') {
      finish()
      settle?.resolve(message)
    } else {
      finish()
      settle?.reject(new ZipJobError(message.code, message.message, message.failed))
    }
  }
  worker.onerror = () => {
    finish()
    settle?.reject(new ZipJobError('failed', 'The ZIP worker could not run in this browser.', []))
  }

  worker.postMessage({ type: 'start', inputs } satisfies ZipWorkerRequest)

  return {
    done,
    cancel: () => {
      finish()
      const error = new Error('The ZIP was cancelled.')
      error.name = 'AbortError'
      settle?.reject(error)
    },
  }
}
