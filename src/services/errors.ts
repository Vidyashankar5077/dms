/**
 * Normalised error for every failure the API layer can produce, so UI code
 * never has to inspect Axios errors or the backend's inconsistent envelopes.
 */
export type ApiErrorKind =
  /** No response at all (offline, DNS, CORS, connection refused). */
  | 'network'
  | 'timeout'
  /** HTTP 401 from an authenticated request. */
  | 'unauthorized'
  /** HTTP 200 with `{ status: false, ... }` (the backend's business-error style). */
  | 'business'
  /** HTTP 5xx or another unexpected status. */
  | 'server'
  /** A response whose shape we could not verify or parse. */
  | 'unexpected-response'

interface ApiErrorOptions {
  httpStatus?: number
  /** Extra diagnostic text that is safe to show (never contains secrets). */
  details?: string
  cause?: unknown
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly httpStatus: number | undefined
  readonly details: string | undefined

  constructor(kind: ApiErrorKind, message: string, options: ApiErrorOptions = {}) {
    super(message, { cause: options.cause })
    this.name = 'ApiError'
    this.kind = kind
    this.httpStatus = options.httpStatus
    this.details = options.details
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** A user-presentable message for any thrown value. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isApiError(error)) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
