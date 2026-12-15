import { describe, expect, it } from 'vitest'
import { getRedirectTarget } from './types'

describe('getRedirectTarget', () => {
  it('accepts same-origin absolute paths', () => {
    expect(getRedirectTarget({ from: '/upload' })).toBe('/upload')
    expect(getRedirectTarget({ from: '/search?x=1' })).toBe('/search?x=1')
  })

  it('rejects open-redirect and malformed targets', () => {
    for (const from of ['//evil.example', 'https://evil.example', '/\\evil.example', 'upload', '', 42, null]) {
      expect(getRedirectTarget({ from })).toBeNull()
    }
    expect(getRedirectTarget(null)).toBeNull()
    expect(getRedirectTarget(undefined)).toBeNull()
    expect(getRedirectTarget({})).toBeNull()
  })
})
