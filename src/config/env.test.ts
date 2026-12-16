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

  it('defaults to the verified token path and row keys (no configuration needed for the real API)', async () => {
    const env = await loadEnv({})
    expect(env.validateOtpTokenPath).toEqual(['data', 'token'])
    expect(env.searchFieldKeys).toEqual({ id: 'document_id', fileName: undefined, fileUrl: 'file_url' })
  })

  it('splits a configured VITE_VALIDATE_OTP_TOKEN_PATH into keys', async () => {
    const env = await loadEnv({ VITE_VALIDATE_OTP_TOKEN_PATH: 'result.access_token' })
    expect(env.validateOtpTokenPath).toEqual(['result', 'access_token'])
  })

  it('treats blank values as unset, so the verified defaults apply', async () => {
    const env = await loadEnv({ VITE_VALIDATE_OTP_TOKEN_PATH: '  ', VITE_SEARCH_ID_KEY: '', VITE_SEARCH_FILE_URL_KEY: ' ' })
    expect(env.validateOtpTokenPath).toEqual(['data', 'token'])
    expect(env.searchFieldKeys.id).toBe('document_id')
    expect(env.searchFieldKeys.fileUrl).toBe('file_url')
  })

  it('lets another backend override the row keys', async () => {
    const env = await loadEnv({ VITE_SEARCH_ID_KEY: 'doc_id', VITE_SEARCH_FILE_URL_KEY: 'file_path', VITE_SEARCH_FILE_NAME_KEY: 'name' })
    expect(env.searchFieldKeys).toEqual({ id: 'doc_id', fileName: 'name', fileUrl: 'file_path' })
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
