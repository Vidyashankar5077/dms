import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/errors'
import {
  MISSING_TOKEN_MESSAGE,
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
  // Shape of the real body (verified 2026-12-16); the values are made up.
  const real = {
    status: true,
    data: {
      token: 'abc-secret-123',
      user_id: 'u-1',
      user_name: 'Test User',
      roles: [{ id: 1, role: 'User', role_slug: 'user', home: '/home' }],
    },
  }

  it('reads the token from the real body at the default path data.token', () => {
    expect(VALIDATE_OTP_TOKEN_PATH).toEqual(['data', 'token'])
    expect(adaptValidateOtpResponse(real)).toEqual({
      token: 'abc-secret-123',
      userId: 'u-1',
      userName: 'Test User',
    })
  })

  it('accepts a numeric user_id and trims text', () => {
    const result = adaptValidateOtpResponse({ data: { token: 't', user_id: 42, user_name: '  Asha ' } })
    expect(result).toEqual({ token: 't', userId: '42', userName: 'Asha' })
  })

  it('still signs in when user_id / user_name are missing, blank or of the wrong type', () => {
    expect(adaptValidateOtpResponse({ data: { token: 't' } })).toEqual({
      token: 't',
      userId: undefined,
      userName: undefined,
    })
    const odd = adaptValidateOtpResponse({ data: { token: 't', user_id: '  ', user_name: { x: 1 } } })
    expect(odd.userId).toBeUndefined()
    expect(odd.userName).toBeUndefined()
  })

  it('reads user_id next to the token at a configured path', () => {
    const raw = { result: { access_token: 'tok', user_id: 'u-9' } }
    expect(adaptValidateOtpResponse(raw, ['result', 'access_token']).userId).toBe('u-9')
  })

  it('explains a missing token and shows only the masked structure', () => {
    const error = catchApiError(() => adaptValidateOtpResponse({ status: true, data: { user_id: 'secret-user-77' } }))
    expect(error.kind).toBe('unexpected-response')
    expect(error.message).toBe(MISSING_TOKEN_MESSAGE)
    expect(error.message).toMatch(/Request a new OTP/)
    expect(error.details).toContain('"user_id": "string(length 14)"')
    expect(error.details).not.toContain('secret-user-77')
  })

  it('extracts a string at a configured path', () => {
    expect(adaptValidateOtpResponse({ a: { b: 'tok' } }, ['a', 'b']).token).toBe('tok')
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
