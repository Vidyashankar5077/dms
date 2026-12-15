import { Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { isAbortError } from '@/services/fileErrors'
import { detectFileFromBytes } from '@/utils/file'
import { sanitizeFileName, uniqueName, withExtension } from '@/utils/fileName'
import { MAX_ZIP_BYTES, type ZipFailure, type ZipInput, type ZipProgress } from './zipProtocol'

/**
 * ZIP assembly with fflate, kept free of `Worker`, `fetch` and the DOM so it
 * can be unit-tested. `zip.worker.ts` supplies the I/O and runs it inside a
 * native Web Worker; nothing on the page's main thread imports this file.
 *
 *  - Files are processed one at a time and each is read completely before it
 *    is added, so a download that fails half-way is skipped cleanly instead of
 *    leaving a truncated entry in the archive.
 *  - Already-compressed formats (PDF, images, ZIP) are stored, not re-deflated:
 *    it saves CPU and the output is no larger.
 */

export class ZipLimitError extends Error {
  constructor(limit: number) {
    super(`The selected files are larger than the ${Math.round(limit / (1024 * 1024))} MB limit for one ZIP.`)
    this.name = 'ZipLimitError'
  }
}

export interface ZipDeps {
  /** Opens a file as a stream of byte chunks. Throw to mark the file as failed. */
  read: (input: ZipInput, signal: AbortSignal | undefined) => Promise<AsyncIterable<Uint8Array>>
  onProgress?: (progress: ZipProgress) => void
  signal?: AbortSignal
  maxBytes?: number
  /** Minimum gap between byte-level progress reports (file boundaries always report). */
  progressIntervalMs?: number
}

export interface ZipResult {
  chunks: Uint8Array[]
  added: number
  failed: ZipFailure[]
  bytes: number
}

const STORED_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'zip'])

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

function abortError(): Error {
  const error = new Error('The ZIP was cancelled.')
  error.name = 'AbortError'
  return error
}

export async function buildZip(inputs: readonly ZipInput[], deps: ZipDeps): Promise<ZipResult> {
  const { read, onProgress, signal, maxBytes = MAX_ZIP_BYTES, progressIntervalMs = 100 } = deps
  const output: Uint8Array[] = []
  const failed: ZipFailure[] = []
  const usedNames = new Set<string>()
  let added = 0
  let bytes = 0
  let lastReport = 0

  let finish: () => void = () => {}
  let fail: (error: unknown) => void = () => {}
  const finished = new Promise<void>((resolve, reject) => {
    finish = resolve
    fail = reject
  })
  const zip = new Zip((error, chunk, final) => {
    if (error) fail(error)
    else {
      output.push(chunk)
      if (final) finish()
    }
  })

  const report = (completed: number, currentName: string, force: boolean) => {
    const now = Date.now()
    if (!force && now - lastReport < progressIntervalMs) return
    lastReport = now
    onProgress?.({ completed, total: inputs.length, currentName, bytes })
  }

  try {
    for (const [index, input] of inputs.entries()) {
      if (signal?.aborted) throw abortError()
      report(index, input.name, true)

      try {
        const parts: Uint8Array[] = []
        let size = 0
        for await (const part of await read(input, signal)) {
          if (signal?.aborted) throw abortError()
          parts.push(part)
          size += part.length
          bytes += part.length
          if (bytes > maxBytes) throw new ZipLimitError(maxBytes)
          report(index, input.name, false)
        }
        if (size === 0) throw new Error('The file is empty.')

        const detected = detectFileFromBytes(parts[0] as Uint8Array)
        const name = uniqueName(withExtension(sanitizeFileName(input.name), detected?.extension), usedNames)
        const entry = STORED_EXTENSIONS.has(extensionOf(name))
          ? new ZipPassThrough(name)
          : new ZipDeflate(name, { level: 6 })
        zip.add(entry)
        for (const part of parts) entry.push(part, false)
        entry.push(new Uint8Array(0), true)
        added += 1
      } catch (error) {
        if (isAbortError(error) || error instanceof ZipLimitError) throw error
        failed.push({
          name: input.name,
          reason: error instanceof Error && error.message ? error.message : 'The file could not be read.',
        })
      }
    }

    zip.end()
    await finished
    report(inputs.length, '', true)
    return { chunks: output, added, failed, bytes }
  } catch (error) {
    zip.terminate()
    throw error
  }
}
