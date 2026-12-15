import { createDemoFile } from '@/demo/demoFiles'
import { detectFile } from '@/utils/file'
import { withExtension } from '@/utils/fileName'
import { httpFileError, toFileAccessError } from './fileErrors'
import type { FileSource } from './fileSource'

/**
 * Reads one document's bytes for preview or single download.
 *
 * There is NO download endpoint in the API, so the only real source is a file
 * URL from a search row. It is fetched with a plain GET, without credentials
 * and without the `token` header: whether the file host wants that header is
 * unverified, and adding a custom header to a cross-origin request forces a
 * CORS preflight the host may not answer. If the host does require it, the
 * result is a clear 401/403 message (see `fileErrors.ts`).
 */
export interface LoadedFile {
  blob: Blob
  /** Name to save under, with an extension recovered from the content when the name has none. */
  fileName: string
  kind: 'pdf' | 'image' | 'other'
  mime: string
}

export async function loadFile(source: FileSource, signal?: AbortSignal): Promise<LoadedFile> {
  if (source.kind === 'unavailable') {
    throw new Error('This document has no file location.')
  }

  if (source.kind === 'demo') {
    const demo = createDemoFile(source.spec)
    return {
      blob: new Blob([demo.bytes as BlobPart], { type: demo.mime }),
      fileName: withExtension(source.fileName, demo.extension),
      kind: demo.kind === 'unsupported' ? 'other' : demo.kind,
      mime: demo.mime,
    }
  }

  let response: Response
  try {
    response = await fetch(source.url, { signal, credentials: 'omit' })
  } catch (error) {
    throw toFileAccessError(error)
  }
  if (!response.ok) throw httpFileError(response.status)

  let raw: Blob
  try {
    raw = await response.blob()
  } catch (error) {
    throw toFileAccessError(error)
  }

  // Trust the bytes, not the server's Content-Type: this decides what may be
  // rendered inline, and only PDF and raster images ever are.
  const detected = await detectFile(raw)
  const mime = detected?.mime ?? (raw.type || 'application/octet-stream')
  return {
    blob: new Blob([raw], { type: mime }),
    fileName: withExtension(source.fileName, detected?.extension),
    kind: detected?.kind ?? 'other',
    mime,
  }
}

/** Saves a blob through a temporary link, which also works for cross-origin sources. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  // The click starts the download synchronously; revoke a little later to be safe.
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
