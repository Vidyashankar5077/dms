import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import { API_MAX_LENGTH, PAGE_SIZES } from '@/constants/search'
import { buildSearchRequest, splitSearchRequest } from './searchRequest'

describe('buildSearchRequest', () => {
  it('sends the Postman defaults for an empty search', () => {
    expect(buildSearchRequest(EMPTY_FILTERS, 1, 10)).toEqual({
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
    })
  })

  it('maps every filter to its API key', () => {
    const request = buildSearchRequest(
      {
        query: '  invoice  ',
        majorHead: 'Professional',
        minorHead: 'Accounts',
        tags: ['RMC', 'Q1'],
        uploadedBy: '',
        fromDate: new Date(2024, 0, 5),
        toDate: new Date(2024, 11, 31),
      },
      1,
      10,
    )
    expect(request).toMatchObject({
      major_head: 'Professional',
      minor_head: 'Accounts',
      from_date: '05-01-2024',
      to_date: '31-12-2024',
      tags: [{ tag_name: 'RMC' }, { tag_name: 'Q1' }],
      uploaded_by: '',
      search: { value: 'invoice' },
    })
  })

  it('sends the uploader in the existing uploaded_by field, trimmed, and leaves it empty otherwise', () => {
    expect(buildSearchRequest({ ...EMPTY_FILTERS, uploadedBy: '  mock-user ' }, 1, 10).uploaded_by).toBe('mock-user')
    expect(buildSearchRequest(EMPTY_FILTERS, 1, 10).uploaded_by).toBe('')
  })

  it('uses start as a row offset, not a page number', () => {
    expect(buildSearchRequest(EMPTY_FILTERS, 3, 25)).toMatchObject({ start: 50, length: 25 })
    expect(buildSearchRequest(EMPTY_FILTERS, 2, 100)).toMatchObject({ start: 100, length: 100 })
  })

  it('refuses a page size above the client maximum', () => {
    expect(() => buildSearchRequest(EMPTY_FILTERS, 1, 5000)).toThrow()
  })
})

describe('splitSearchRequest', () => {
  const base = (start: number, length: number) => ({
    ...buildSearchRequest(EMPTY_FILTERS, 1, 10),
    start,
    length,
  })

  it('leaves a request within the API maximum untouched', () => {
    expect(splitSearchRequest(base(20, 100))).toEqual([base(20, 100)])
    expect(splitSearchRequest(base(0, 10))).toEqual([base(0, 10)])
  })

  it('splits a large page into consecutive, non-overlapping requests', () => {
    const chunks = splitSearchRequest(base(2000, 250))
    expect(chunks.map((c) => [c.start, c.length])).toEqual([
      [2000, 100],
      [2100, 100],
      [2200, 50],
    ])
  })

  it('covers exactly the requested rows for every page size offered', () => {
    for (const size of PAGE_SIZES) {
      const chunks = splitSearchRequest(base(size * 3, size))
      expect(chunks.reduce((sum, c) => sum + c.length, 0)).toBe(size)
      expect(chunks.every((c) => c.length <= API_MAX_LENGTH)).toBe(true)
      expect(chunks[0]?.start).toBe(size * 3)
      chunks.slice(1).forEach((c, i) => expect(c.start).toBe((chunks[i]?.start ?? 0) + (chunks[i]?.length ?? 0)))
    }
  })

  it('keeps every filter on every chunk', () => {
    const request = buildSearchRequest({ ...EMPTY_FILTERS, query: 'x', tags: ['RMC'] }, 1, 250)
    for (const chunk of splitSearchRequest(request)) {
      expect(chunk.search.value).toBe('x')
      expect(chunk.tags).toEqual([{ tag_name: 'RMC' }])
    }
  })
})
