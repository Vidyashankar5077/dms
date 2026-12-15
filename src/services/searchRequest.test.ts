import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import { buildSearchRequest } from './searchRequest'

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
      search: { value: 'invoice' },
    })
  })

  it('uses start as a row offset, not a page number', () => {
    expect(buildSearchRequest(EMPTY_FILTERS, 3, 25)).toMatchObject({ start: 50, length: 25 })
    expect(buildSearchRequest(EMPTY_FILTERS, 2, 100)).toMatchObject({ start: 100, length: 100 })
  })

  it('refuses a page size above the client maximum', () => {
    expect(() => buildSearchRequest(EMPTY_FILTERS, 1, 5000)).toThrow()
  })
})
