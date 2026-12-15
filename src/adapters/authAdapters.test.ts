import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/errors'
import {
  VALIDATE_OTP_TOKEN_PATH,
  adaptGenerateOtpResponse,
  adaptValidateOtpResponse,
} from './authAdapters'

function catchApiError(fn: () => unknown): ApiError {
  try {
    fn()
  } catch (error) {
    if (error instanceof ApiError) return error
    throw error
  }
  throw new Error('Expected an ApiError to be thrown')
}

describe('adaptValidateOtpResponse', () => {
  it('fails closed while the token location is unverified, and never leaks values', () => {
    expect(VALIDATE_OTP_TOKEN_PATH).toBeNull()
    const error = catchApiError(() => adaptValidateOtpResponse({ status: true, data: { token: 'abc-secret-123' } }))
    expect(error.kind).toBe('unexpected-response')
    expect(error.details).toContain('"token": "string(length 14)"')
    expect(error.details).not.toContain('abc-secret-123')
  })

  // The path below is a TEST INPUT exercising the extraction mechanism, not a
  // claim about the real API's response format.
  it('extracts a string at the configured path', () => {
    expect(adaptValidateOtpResponse({ a: { b: 'tok' } }, ['a', 'b'])).toEqual({ token: 'tok' })
  })

  it('rejects a missing, empty or non-string token at the configured path', () => {
    for (const raw of [{}, { a: { b: '' } }, { a: { b: 42 } }, { a: 'x' }, null, 'text']) {
      expect(catchApiError(() => adaptValidateOtpResponse(raw, ['a', 'b'])).kind).toBe('unexpected-response')
    }
  })
})

describe('adaptGenerateOtpResponse', () => {
  it('returns server text when present', () => {
    expect(adaptGenerateOtpResponse({ status: true, message: ' OTP sent ' })).toEqual({ message: 'OTP sent' })
    expect(adaptGenerateOtpResponse({ status: true, data: 'sent' })).toEqual({ message: 'sent' })
  })

  it('accepts a body without text', () => {
    expect(adaptGenerateOtpResponse({ status: true })).toEqual({ message: undefined })
  })

  it('rejects non-object bodies', () => {
    expect(catchApiError(() => adaptGenerateOtpResponse('ok')).kind).toBe('unexpected-response')
    expect(catchApiError(() => adaptGenerateOtpResponse(null)).kind).toBe('unexpected-response')
  })
})
