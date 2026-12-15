import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** `env.ts` validates import.meta.env once at import time, so each case re-imports it. */
async function loadEnv(overrides: Record<string, string>) {
  vi.resetModules()
  for (const [key, value] of Object.entries(overrides)) vi.stubEnv(key, value)
  return (await import('./env')).env
}

describe('environment configuration', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('has no token path until one is configured (sign-in must fail closed)', async () => {
    const env = await loadEnv({})
    expect(env.validateOtpTokenPath).toBeNull()
  })

  it('splits VITE_VALIDATE_OTP_TOKEN_PATH into keys', async () => {
    const env = await loadEnv({ VITE_VALIDATE_OTP_TOKEN_PATH: 'data.token' })
    expect(env.validateOtpTokenPath).toEqual(['data', 'token'])
  })

  it('treats an empty VITE_VALIDATE_OTP_TOKEN_PATH as unset', async () => {
    const env = await loadEnv({ VITE_VALIDATE_OTP_TOKEN_PATH: '  ' })
    expect(env.validateOtpTokenPath).toBeNull()
  })

  it.each(['data..token', '.token', 'data.', 'data token', 'data/token'])(
    'rejects a malformed token path (%s)',
    async (bad) => {
      await expect(loadEnv({ VITE_VALIDATE_OTP_TOKEN_PATH: bad })).rejects.toThrow(/VITE_VALIDATE_OTP_TOKEN_PATH/)
    },
  )

  it('rejects a base URL that is not absolute', async () => {
    await expect(loadEnv({ VITE_API_BASE_URL: '/relative' })).rejects.toThrow(/VITE_API_BASE_URL/)
  })

  it('strips trailing slashes from the base URL', async () => {
    const env = await loadEnv({ VITE_API_BASE_URL: 'https://example.test/api///' })
    expect(env.apiBaseUrl).toBe('https://example.test/api')
  })

  it('defaults the upload cap to 10 MB and honours an override', async () => {
    expect((await loadEnv({})).maxUploadBytes).toBe(10 * 1024 * 1024)
    expect((await loadEnv({ VITE_MAX_UPLOAD_MB: '2' })).maxUploadBytes).toBe(2 * 1024 * 1024)
  })

  it('rejects an invalid search field name', async () => {
    await expect(loadEnv({ VITE_SEARCH_FILE_URL_KEY: 'a b;c' })).rejects.toThrow(/VITE_SEARCH_FILE_URL_KEY/)
  })
})
