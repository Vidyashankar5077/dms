/**
 * Errors from reading a document file (as opposed to calling the JSON API).
 * DOM-free so the ZIP worker can use it. Messages say what happened and what
 * to try; none claim a cause the browser cannot actually tell apart.
 */
export type FileErrorKind = 'unauthorized' | 'not-found' | 'http' | 'network' | 'aborted'

export class FileAccessError extends Error {
  readonly kind: FileErrorKind
  readonly status: number | undefined

  constructor(kind: FileErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'FileAccessError'
    this.kind = kind
    this.status = status
  }
}

export function httpFileError(status: number): FileAccessError {
  if (status === 401 || status === 403) {
    return new FileAccessError(
      'unauthorized',
      `The file server refused access (HTTP ${status}). File links expire 30 minutes after a search: search again to get a fresh link.`,
      status,
    )
  }
  if (status === 404 || status === 410) {
    return new FileAccessError('not-found', 'The file was not found on the server (it may have been removed).', status)
  }
  return new FileAccessError('http', `The file server responded with HTTP ${status}.`, status)
}

export function networkFileError(): FileAccessError {
  return new FileAccessError(
    'network',
    'The file could not be reached. The file server may be offline, or it does not allow this site to read it (CORS).',
  )
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError') ||
    (error instanceof FileAccessError && error.kind === 'aborted')
  )
}

/** Normalises anything thrown while fetching a file. */
export function toFileAccessError(error: unknown): FileAccessError {
  if (error instanceof FileAccessError) return error
  if (isAbortError(error)) return new FileAccessError('aborted', 'The download was cancelled.')
  // fetch() rejects with a bare TypeError for DNS, offline, TLS and CORS failures alike.
  return networkFileError()
}
