import { describe, expect, it } from 'vitest'
import { isApiError } from '@/services/errors'
import { parseResponse } from './parse'
import {
  objectBodySchema,
  rowTagsSchema,
  searchEnvelopeSchema,
  tagsResponseSchema,
  textFieldSchema,
  tokenSchema,
} from './responses'
import { documentRecordSchema, searchApiRequestSchema, searchRequestSchema, searchResultPageSchema } from './search'

describe('parseResponse', () => {
  it('returns the parsed value', () => {
    expect(parseResponse(tokenSchema, ' abc ', 'bad')).toBe('abc')
  })

  it('throws an unexpected-response ApiError with a masked structure and paths, never values', () => {
    try {
      parseResponse(searchEnvelopeSchema, { token: 'super-secret-value', data: 'not-an-array' }, 'Unrecognised')
      throw new Error('should have thrown')
    } catch (error) {
      expect(isApiError(error) && error.kind).toBe('unexpected-response')
      expect((error as Error).message).toBe('Unrecognised')
      const details = (error as { details: string }).details
      expect(details).toContain('"token": "string(length 18)"')
      expect(details).toContain('Problems:')
      expect(details).not.toContain('super-secret-value')
      expect(details).not.toContain('not-an-array')
    }
  })
})

describe('searchEnvelopeSchema', () => {
  it('accepts a bare array and a { data } object, with the first valid count winning', () => {
    expect(searchEnvelopeSchema.parse([1, 2])).toEqual({ list: [1, 2], total: undefined })
    expect(searchEnvelopeSchema.parse({ data: [1], recordsFiltered: 4, recordsTotal: 9 })).toEqual({ list: [1], total: 4 })
    expect(searchEnvelopeSchema.parse({ data: [1], recordsFiltered: 'x', recordsTotal: 9 }).total).toBe(9)
    expect(searchEnvelopeSchema.parse({ data: [], recordsFiltered: -1 }).total).toBeUndefined()
    expect(searchEnvelopeSchema.parse({ data: [], recordsFiltered: 1.5 }).total).toBeUndefined()
  })

  it('rejects everything else', () => {
    for (const bad of [null, undefined, 'x', 3, {}, { data: 'x' }, { data: null }, { items: [] }]) {
      expect(searchEnvelopeSchema.safeParse(bad).success).toBe(false)
    }
  })
})

describe('field schemas', () => {
  it('textFieldSchema trims strings and numbers and treats anything else as absent', () => {
    expect(textFieldSchema.parse('  a ')).toBe('a')
    expect(textFieldSchema.parse(42)).toBe('42')
    for (const absent of ['', '   ', null, undefined, {}, [], true, NaN, Infinity]) {
      expect(textFieldSchema.parse(absent)).toBeUndefined()
    }
  })

  it('rowTagsSchema accepts strings, { tag_name } and { id, label } objects, drops blanks, and rejects other shapes', () => {
    expect(rowTagsSchema.parse(['a', ' b ', ''])).toEqual(['a', 'b'])
    expect(rowTagsSchema.parse([{ tag_name: 'x', extra: 1 }])).toEqual(['x'])
    expect(rowTagsSchema.parse([{ id: 'y', label: 'y' }, { id: '', label: '' }])).toEqual(['y'])
    expect(rowTagsSchema.parse(undefined)).toEqual([])
    expect(rowTagsSchema.parse('')).toEqual([])
    for (const bad of ['RMC,Q1', [{ name: 'x' }], [1], [null], { tag_name: 'x' }, null]) {
      expect(rowTagsSchema.safeParse(bad).success).toBe(false)
    }
  })

  it('tagsResponseSchema accepts the real layout and the fallbacks only, reduced to names', () => {
    expect(tagsResponseSchema.parse({ status: true, data: [{ id: '2024', label: '2024' }] })).toEqual(['2024'])
    expect(tagsResponseSchema.parse(['a'])).toEqual(['a'])
    expect(tagsResponseSchema.parse({ data: [{ tag_name: 'a' }] })).toEqual(['a'])
    for (const bad of [null, {}, { data: 'x' }, [{ id: 1 }], 'x']) {
      expect(tagsResponseSchema.safeParse(bad).success).toBe(false)
    }
  })

  it('objectBodySchema accepts objects only', () => {
    expect(objectBodySchema.safeParse({}).success).toBe(true)
    for (const bad of [[], null, 'x', 1]) expect(objectBodySchema.safeParse(bad).success).toBe(false)
  })

  it('tokenSchema requires a non-blank string', () => {
    for (const bad of ['', '   ', 1, null, undefined, {}]) expect(tokenSchema.safeParse(bad).success).toBe(false)
  })
})

describe('request schemas', () => {
  const valid = {
    major_head: '',
    minor_head: '',
    from_date: '',
    to_date: '',
    tags: [],
    uploaded_by: '',
    start: 0,
    length: 10,
    filterId: '',
    search: { value: '' },
  }

  it('accept the Postman default body', () => {
    expect(searchRequestSchema.safeParse(valid).success).toBe(true)
    expect(searchRequestSchema.safeParse({ ...valid, from_date: '2024-02-01', to_date: '2024-02-12' }).success).toBe(true)
    expect(searchApiRequestSchema.safeParse(valid).success).toBe(true)
  })

  it('reject malformed dates, negative or fractional offsets, empty tag names and unknown lengths', () => {
    for (const bad of [
      { ...valid, from_date: '01-01-2024' },
      { ...valid, to_date: '2024-1-1' },
      { ...valid, start: -1 },
      { ...valid, start: 1.5 },
      { ...valid, tags: [{ tag_name: '' }] },
      { ...valid, length: 0 },
      { ...valid, length: 1001 },
      { ...valid, search: 'x' },
    ]) {
      expect(searchRequestSchema.safeParse(bad).success).toBe(false)
    }
  })

  it('keeps a single HTTP request to the API maximum while a page may be larger', () => {
    expect(searchRequestSchema.safeParse({ ...valid, length: 1000 }).success).toBe(true)
    expect(searchApiRequestSchema.safeParse({ ...valid, length: 100 }).success).toBe(true)
    expect(searchApiRequestSchema.safeParse({ ...valid, length: 101 }).success).toBe(false)
  })
})

describe('result schemas', () => {
  it('documentRecordSchema requires a key and a tag array', () => {
    expect(documentRecordSchema.safeParse({ key: 'row-0', tags: [] }).success).toBe(true)
    expect(documentRecordSchema.safeParse({ key: '', tags: [] }).success).toBe(false)
    expect(documentRecordSchema.safeParse({ key: 'a', tags: 'x' }).success).toBe(false)
    expect(documentRecordSchema.safeParse({ key: 'a', tags: [], fileName: 5 }).success).toBe(false)
  })

  it('searchResultPageSchema rejects a negative or fractional total', () => {
    const base = { rows: [], unmappedKeys: [] }
    expect(searchResultPageSchema.safeParse({ ...base, total: 3 }).success).toBe(true)
    expect(searchResultPageSchema.safeParse({ ...base, total: -3 }).success).toBe(false)
    expect(searchResultPageSchema.safeParse({ ...base, total: 1.2 }).success).toBe(false)
  })
})
