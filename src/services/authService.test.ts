import { afterEach, describe, expect, it } from 'vitest'
import { apiClient } from './apiClient'
import { validateOtp } from './authService'

const original = apiClient.defaults.adapter

function respondWith(body: unknown) {
  let sent: unknown
  apiClient.defaults.adapter = (config) => {
    sent = JSON.parse(String(config.data))
    return Promise.resolve({ data: body, status: 200, statusText: '', headers: {}, config })
  }
  return () => sent
}

afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('validateOtp', () => {
  it('keeps the token, the server user_id and user_name in the session', async () => {
    const sent = respondWith({ status: true, data: { token: 'tok-1', user_id: 'nitin', user_name: 'Nitin', roles: [] } })
    const session = await validateOtp('9000000000', '123456')
    expect(sent()).toEqual({ mobile_number: '9000000000', otp: '123456' })
    expect(session).toEqual({ token: 'tok-1', mobileNumber: '9000000000', userId: 'nitin', userName: 'Nitin' })
  })

  it('omits userId / userName when the server sends none, and still signs in', async () => {
    respondWith({ status: true, data: { token: 'tok-2' } })
    const session = await validateOtp('9000000000', '123456')
    expect(session).toEqual({ token: 'tok-2', mobileNumber: '9000000000' })
    expect(Object.keys(session)).not.toContain('userId')
  })
})
