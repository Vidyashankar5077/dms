import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTH_HEADER,
  OFFLINE_MESSAGE,
  SERVER_BUSY_MESSAGE,
  apiClient,
  setRequestRateLimit,
  setUnauthorizedHandler,
} from './apiClient'
import { ApiError } from './errors'
import { saveSession } from './sessionPersistence'

// Response bodies below are copies of shapes OBSERVED on the live API
// (2026-12-15), except `ok`, a generic success placeholder.
const OBSERVED = {
  notRegistered: { status: false, data: 'This Mobile Number is not yet Registered.' },
  invalidOtp: { status: false, message: 'Error : Invalid OTP' },
  unauthorized: { message: 'Un-Authorized Request.', status: false },
}

let seen: InternalAxiosRequestConfig | undefined

function respondWith(status: number, data: unknown): AxiosAdapter {
  return async (config) => {
    seen = config
    const response = { data, status, statusText: '', headers: {}, config }
    if (status >= 400) {
      throw new AxiosError(`HTTP ${status}`, AxiosError.ERR_BAD_REQUEST, config, {}, response)
    }
    return response
  }
}

async function failure(call: () => Promise<unknown>): Promise<ApiError> {
  try {
    await call()
  } catch (error) {
    if (error instanceof ApiError) return error
    throw error
  }
  throw new Error('Expected the request to fail')
}

describe('apiClient', () => {
  const original = apiClient.defaults.adapter

  beforeEach(() => {
    localStorage.clear()
    seen = undefined
  })

  afterEach(() => {
    apiClient.defaults.adapter = original
    setUnauthorizedHandler(null)
  })

  it('uses the configured base URL', () => {
    expect(apiClient.defaults.baseURL).toBe('https://api.test.invalid/api/documentManagement')
  })

  it('injects the stored token in the exact "token" header and never uses Authorization', async () => {
    saveSession({ token: 'tok-123', mobileNumber: '9000000000' })
    apiClient.defaults.adapter = respondWith(200, { ok: true })
    await apiClient.post('/documentTags', { term: '' })
    expect(AUTH_HEADER).toBe('token')
    expect(seen?.headers.get('token')).toBe('tok-123')
    expect(seen?.headers.has('Authorization')).toBe(false)
  })

  it('sends no token header when signed out', async () => {
    apiClient.defaults.adapter = respondWith(200, { ok: true })
    await apiClient.post('/generateOTP', { mobile_number: '1' })
    expect(seen?.headers.has('token')).toBe(false)
  })

  it('turns HTTP 200 + status:false into a business ApiError, reading either message field', async () => {
    apiClient.defaults.adapter = respondWith(200, OBSERVED.notRegistered)
    const a = await failure(() => apiClient.post('/generateOTP', {}))
    expect(a.kind).toBe('business')
    expect(a.message).toBe('This Mobile Number is not yet Registered.')

    apiClient.defaults.adapter = respondWith(200, OBSERVED.invalidOtp)
    const b = await failure(() => apiClient.post('/validateOTP', {}))
    expect(b.kind).toBe('business')
    expect(b.message).toBe('Invalid OTP') // the server's "Error : " prefix is dropped
  })

  it('treats 401 with a session as expiry: notifies the handler and throws unauthorized', async () => {
    saveSession({ token: 'old', mobileNumber: '9000000000' })
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    apiClient.defaults.adapter = respondWith(401, OBSERVED.unauthorized)
    const error = await failure(() => apiClient.post('/searchDocumentEntry', {}))
    expect(error.kind).toBe('unauthorized')
    expect(error.httpStatus).toBe(401)
    expect(error.message).toBe('Un-Authorized Request.')
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('does not trigger session expiry for a 401 on a request that carried no token', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    apiClient.defaults.adapter = respondWith(401, OBSERVED.unauthorized)
    const error = await failure(() => apiClient.post('/validateOTP', {}))
    expect(error.kind).toBe('unauthorized')
    expect(handler).not.toHaveBeenCalled()
  })

  it('maps 5xx to a server error', async () => {
    apiClient.defaults.adapter = respondWith(503, 'Service Unavailable')
    const error = await failure(() => apiClient.post('/generateOTP', {}))
    expect(error.kind).toBe('server')
    expect(error.httpStatus).toBe(503)
  })

  it('explains a turned-away request the same way whether or not its status can be read', async () => {
    apiClient.defaults.adapter = respondWith(503, 'Too many calls! We can only allow 5 per Second')
    expect((await failure(() => apiClient.post('/documentTags', {}))).message).toBe(SERVER_BUSY_MESSAGE)

    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    }
    expect((await failure(() => apiClient.post('/documentTags', {}))).message).toBe(SERVER_BUSY_MESSAGE)

    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect((await failure(() => apiClient.post('/documentTags', {}))).message).toBe(OFFLINE_MESSAGE)
    online.mockRestore()
  })

  it('paces requests to the configured rate', async () => {
    setRequestRateLimit(1, 60)
    const sentAt: number[] = []
    apiClient.defaults.adapter = async (config) => {
      sentAt.push(Date.now())
      return { data: {}, status: 200, statusText: '', headers: {}, config }
    }
    await Promise.all([apiClient.post('/documentTags', {}), apiClient.post('/documentTags', {})])
    setRequestRateLimit(Number.POSITIVE_INFINITY)
    expect((sentAt[1] ?? 0) - (sentAt[0] ?? 0)).toBeGreaterThanOrEqual(55)
  })

  it('maps a missing response to network and timeout errors', async () => {
    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    }
    expect((await failure(() => apiClient.post('/generateOTP', {}))).kind).toBe('network')

    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError('timeout', AxiosError.ECONNABORTED, config)
    }
    expect((await failure(() => apiClient.post('/generateOTP', {}))).kind).toBe('timeout')
  })
})
