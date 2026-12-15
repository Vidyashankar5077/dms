import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SEARCH_STATE,
  EMPTY_FILTERS,
  filtersKey,
  hasActiveFilters,
  parseSearchParams,
  serializeSearchState,
} from './searchParams'

const parse = (query: string) => parseSearchParams(new URLSearchParams(query))

describe('search URL state', () => {
  it('an empty URL is the default state', () => {
    expect(parse('')).toEqual(DEFAULT_SEARCH_STATE)
    expect(serializeSearchState(DEFAULT_SEARCH_STATE).toString()).toBe('')
  })

  it('round-trips every filter and the paging position', () => {
    const state = {
      filters: {
        query: 'invoice',
        majorHead: 'Professional' as const,
        minorHead: 'Accounts',
        tags: ['RMC', 'Q1 2024'],
        uploadedBy: 'mock-user',
        fromDate: new Date(2024, 0, 1),
        toDate: new Date(2024, 11, 31),
      },
      page: 3,
      pageSize: 25,
    }
    const params = serializeSearchState(state)
    expect(params.toString()).toBe(
      'q=invoice&major=Professional&minor=Accounts&tag=RMC&tag=Q1+2024&by=mock-user&from=2024-01-01&to=2024-12-31&size=25&page=3',
    )
    expect(parse(params.toString())).toEqual(state)
  })

  it('ignores hand-edited garbage instead of throwing', () => {
    const state = parse('major=Secret&minor=x&page=-2&size=7&from=nope&to=2024-02-31&tag=&tag=%20')
    expect(state).toEqual(DEFAULT_SEARCH_STATE)
  })

  it('drops a minor head that has no valid category', () => {
    expect(parse('minor=Accounts').filters.minorHead).toBe('')
    expect(parse('major=Personal&minor=Tom').filters.minorHead).toBe('Tom')
  })

  it('only accepts the offered page sizes', () => {
    expect(parse('size=50').pageSize).toBe(50)
    expect(parse('size=51').pageSize).toBe(10)
    expect(parse('size=100000').pageSize).toBe(10)
  })

  it('de-duplicates tags case-insensitively and caps their count', () => {
    expect(parse('tag=RMC&tag=rmc&tag=Audit').filters.tags).toEqual(['RMC', 'Audit'])
    const many = Array.from({ length: 30 }, (_, i) => `tag=t${i}`).join('&')
    expect(parse(many).filters.tags).toHaveLength(20)
  })

  it('drops an inverted date range end rather than failing validation', () => {
    const { filters } = parse('from=2024-05-01&to=2024-01-01')
    expect(filters.fromDate).toBeDefined()
    expect(filters.toDate).toBeUndefined()
  })

  it('only writes non-default paging values', () => {
    expect(serializeSearchState({ ...DEFAULT_SEARCH_STATE, page: 2 }).toString()).toBe('page=2')
    expect(serializeSearchState({ ...DEFAULT_SEARCH_STATE, pageSize: 50 }).toString()).toBe('size=50')
  })

  it('detects active filters and ignores paging in the filter key', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, query: ' x ' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, query: '   ' })).toBe(false)
    expect(filtersKey({ ...EMPTY_FILTERS, query: 'a' })).toBe('q=a')
  })
})
