import { describe, expect, it } from 'vitest'
import { mobileNumberSchema, otpSchema } from './auth'

function mobileError(value: string): string | undefined {
  const result = mobileNumberSchema.safeParse({ mobileNumber: value })
  return result.success ? undefined : result.error.issues[0]?.message
}

function otpError(value: string): string | undefined {
  const result = otpSchema.safeParse({ otp: value })
  return result.success ? undefined : result.error.issues[0]?.message
}

describe('mobileNumberSchema', () => {
  it('accepts digits and trims surrounding whitespace', () => {
    expect(mobileError('9000000000')).toBeUndefined()
    expect(mobileError('  9000000000  ')).toBeUndefined()
  })

  it.each(['', '   ', 'hello', 'abc123', '+91 90000 00000', '9000-000-000', 'a@b.com', '90000 00000', '12.5'])(
    'asks for a phone number when given %j',
    (value) => {
      expect(mobileError(value)).toBe('Enter your phone number')
    },
  )

  it('rejects digit strings outside 7-15 digits with a length message', () => {
    expect(mobileError('123456')).toBe('Phone number must be 7 to 15 digits')
    expect(mobileError('1234567890123456')).toBe('Phone number must be 7 to 15 digits')
  })
})

describe('otpSchema', () => {
  it('accepts 4-8 digits', () => {
    expect(otpError('123456')).toBeUndefined()
  })

  it('explains each failure', () => {
    expect(otpError('')).toBe('Enter the OTP')
    expect(otpError('12ab56')).toBe('OTP must contain digits only')
    expect(otpError('123')).toBe('OTP must be 4 to 8 digits')
    expect(otpError('123456789')).toBe('OTP must be 4 to 8 digits')
  })
})
