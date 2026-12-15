import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/errors'
import { adaptSaveDocumentResponse, adaptTagsResponse } from './documentAdapters'

// The shapes below are the adapter's documented CANDIDATE inputs (assumption
// A-15); they are test inputs, not claims about the real API.
describe('adaptTagsResponse', () => {
  it('accepts a top-level array of strings or { tag_name } objects', () => {
    expect(adaptTagsResponse(['a', 'b'])).toEqual(['a', 'b'])
    expect(adaptTagsResponse([{ tag_name: 'a' }, { tag_name: 'b' }])).toEqual(['a', 'b'])
  })

  it('accepts the same list under `data`', () => {
    expect(adaptTagsResponse({ status: true, data: [{ tag_name: 'x' }] })).toEqual(['x'])
  })

  it('trims, drops empties and de-duplicates case-insensitively keeping the first spelling', () => {
    expect(adaptTagsResponse([' Work ', 'work', '', '  ', 'WORK', 'Home'])).toEqual(['Work', 'Home'])
  })

  it('returns an empty list for an empty array', () => {
    expect(adaptTagsResponse([])).toEqual([])
  })

  it('fails with the masked structure for unrecognised shapes', () => {
    for (const raw of [null, 'text', 42, {}, { data: 'x' }, { tags: ['a'] }]) {
      expect(() => adaptTagsResponse(raw)).toThrow(ApiError)
    }
    try {
      adaptTagsResponse({ result: { secret: 'value-123' } })
    } catch (error) {
      expect((error as ApiError).kind).toBe('unexpected-response')
      expect((error as ApiError).details).not.toContain('value-123')
    }
  })

  it('fails on a list containing an unrecognised item', () => {
    expect(() => adaptTagsResponse([{ id: 1 }])).toThrow(ApiError)
    expect(() => adaptTagsResponse(['ok', 5])).toThrow(ApiError)
  })
})

describe('adaptSaveDocumentResponse', () => {
  it('accepts any object body and exposes server text if present', () => {
    expect(adaptSaveDocumentResponse({ status: true })).toEqual({ message: undefined })
    expect(adaptSaveDocumentResponse({ status: true, message: ' Saved ' })).toEqual({ message: 'Saved' })
  })

  it('rejects a non-object body', () => {
    expect(() => adaptSaveDocumentResponse('OK')).toThrow(ApiError)
    expect(() => adaptSaveDocumentResponse(null)).toThrow(ApiError)
  })
})
