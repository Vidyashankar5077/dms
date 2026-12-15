import type { DemoSpec } from '@/demo/demoFiles'

/**
 * Messages between the page and the ZIP worker. Plain, structured-cloneable
 * data only (no functions, no DOM objects).
 */
export type ZipSource =
  | { kind: 'url'; url: string }
  | { kind: 'demo'; spec: DemoSpec }

export interface ZipInput {
  /** Desired name inside the archive; the worker makes it safe and unique. */
  name: string
  source: ZipSource
}

export interface ZipFailure {
  name: string
  reason: string
}

export interface ZipProgress {
  /** Files finished so far (added or failed). */
  completed: number
  total: number
  currentName: string
  /** Bytes of file data read so far. */
  bytes: number
}

export type ZipWorkerRequest = { type: 'start'; inputs: ZipInput[] }

export type ZipWorkerEvent =
  | ({ type: 'progress' } & ZipProgress)
  | {
      type: 'done'
      blob: Blob
      added: number
      failed: ZipFailure[]
      bytes: number
      /** True when the archive was really built in a worker (no `document`). */
      inWorker: boolean
    }
  | { type: 'error'; code: 'empty' | 'too-large' | 'failed'; message: string; failed: ZipFailure[] }

/** Archives are assembled in memory, so there is a ceiling on one ZIP. */
export const MAX_ZIP_BYTES = 1024 * 1024 * 1024
