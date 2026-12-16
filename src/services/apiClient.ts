import axios, { AxiosError } from 'axios'
import { env } from '@/config/env'
import { isRecord } from '@/utils/shape'
import { ApiError } from './errors'
import { getStoredToken } from './sessionPersistence'

/** The exact header name the backend expects (see Postman collection). */
export const AUTH_HEADER = 'token'

/**
 * Central Axios instance. Every API call goes through this client so the base
 * URL, auth header and error normalisation live in one place.
 *
 * NOTE: no default Content-Type is set on purpose. Axios derives it from the
 * body, which keeps multipart uploads working (the browser must generate the
 * boundary itself).
 */
export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 30_000,
  headers: { Accept: 'application/json' },
})

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

/** Registered by the auth provider so a 401 can end the session. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

/**
 * The backend reports errors with two different field names. Both were
 * observed in live responses: `{status:false, data:"..."}` (generateOTP) and
 * `{status:false, message:"..."}` (validateOTP, 401 responses).
 */
function messageFromBody(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined
  for (const key of ['message', 'data'] as const) {
    const value = body[key]
    // The server prefixes some messages with "Error : " (e.g. "Error : Invalid OTP"); the UI already says it is an error.
    const text = typeof value === 'string' ? value.trim().replace(/^error\s*:\s*/i, '').trim() : ''
    if (text) return text
  }
  return undefined
}

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token && !config.headers.has(AUTH_HEADER)) {
    config.headers.set(AUTH_HEADER, token)
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => {
    // The backend returns business failures as HTTP 200 with `status: false`.
    // Without this, a failed OTP would look like a success.
    if (isRecord(response.data) && response.data.status === false) {
      throw new ApiError('business', messageFromBody(response.data) ?? 'The request was rejected by the server.', {
        httpStatus: response.status,
      })
    }
    return response
  },
  (error: unknown) => {
    if (error instanceof ApiError) throw error
    // A deliberate abort (user cancelled, query superseded) is not a failure.
    if (axios.isCancel(error)) throw error

    if (axios.isAxiosError(error)) {
      const response = error.response

      if (!response) {
        if (error.code === AxiosError.ECONNABORTED || error.code === AxiosError.ETIMEDOUT) {
          throw new ApiError('timeout', 'The server took too long to respond. Please try again.', { cause: error })
        }
        throw new ApiError('network', 'Unable to reach the server. Check your internet connection and try again.', {
          cause: error,
        })
      }

      if (response.status === 401) {
        // Only an existing session can "expire". A 401 on a request sent
        // without a token (e.g. during login) is just an error.
        if (error.config?.headers?.has(AUTH_HEADER)) unauthorizedHandler?.()
        throw new ApiError(
          'unauthorized',
          messageFromBody(response.data) ?? 'Your session is not authorised. Please sign in again.',
          { httpStatus: 401, cause: error },
        )
      }

      if (response.status >= 500) {
        throw new ApiError('server', 'The server encountered an error. Please try again later.', {
          httpStatus: response.status,
          cause: error,
        })
      }

      throw new ApiError('business', messageFromBody(response.data) ?? `Request failed (HTTP ${response.status}).`, {
        httpStatus: response.status,
        cause: error,
      })
    }

    throw error
  },
)
