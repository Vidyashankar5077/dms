import { MAJOR_HEADS, type MajorHead } from '@/constants/heads'
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, SEARCH_LIMITS } from '@/constants/search'
import type { SearchFormValues } from '@/schemas/search'
import { fromUrlDate, toUrlDate } from './date'

/**
 * Search state lives in the URL, so a refresh, the back button or a shared link
 * restores exactly the same filters and page. Parsing is forgiving: any
 * hand-edited or stale value falls back to its default rather than throwing.
 *
 *   ?q=invoice&major=Professional&minor=Accounts&tag=RMC&tag=Q1
 *    &from=2024-01-01&to=2024-12-31&page=3&size=25
 */
export interface SearchState {
  filters: SearchFormValues
  /** 1-based. */
  page: number
  pageSize: number
}

export const EMPTY_FILTERS: SearchFormValues = {
  query: '',
  majorHead: '',
  minorHead: '',
  tags: [],
  uploadedBy: '',
  fromDate: undefined,
  toDate: undefined,
}

export const DEFAULT_SEARCH_STATE: SearchState = {
  filters: EMPTY_FILTERS,
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
}

function isMajorHead(value: string | null): value is MajorHead {
  return MAJOR_HEADS.some((head) => head === value)
}

function positiveInt(value: string | null): number | undefined {
  if (!value || !/^\d{1,6}$/.test(value)) return undefined
  const n = Number(value)
  return n >= 1 ? n : undefined
}

export function parseSearchParams(params: URLSearchParams): SearchState {
  const rawMajor = params.get('major')
  const majorHead = isMajorHead(rawMajor) ? rawMajor : ''
  // A minor head only means something inside its category.
  const minorHead = majorHead ? (params.get('minor') ?? '').trim().slice(0, 100) : ''

  const seen = new Set<string>()
  const tags: string[] = []
  for (const raw of params.getAll('tag')) {
    const tag = raw.trim().slice(0, SEARCH_LIMITS.maxTagLength)
    if (tag && !seen.has(tag.toLowerCase()) && tags.length < SEARCH_LIMITS.maxTags) {
      seen.add(tag.toLowerCase())
      tags.push(tag)
    }
  }

  const fromDate = fromUrlDate(params.get('from'))
  let toDate = fromUrlDate(params.get('to'))
  // An inverted range would be rejected by the form; drop the end instead of failing.
  if (fromDate && toDate && fromDate > toDate) toDate = undefined

  const requestedSize = positiveInt(params.get('size'))
  const pageSize = PAGE_SIZES.find((size) => size === requestedSize) ?? DEFAULT_PAGE_SIZE

  return {
    filters: {
      query: (params.get('q') ?? '').trim().slice(0, SEARCH_LIMITS.maxQueryLength),
      majorHead,
      minorHead,
      tags,
      uploadedBy: (params.get('by') ?? '').trim().slice(0, 100),
      fromDate,
      toDate,
    },
    page: positiveInt(params.get('page')) ?? 1,
    pageSize,
  }
}

/** Only non-default values are written, keeping URLs short and the empty search a clean `/search`. */
export function serializeSearchState(state: SearchState): URLSearchParams {
  const { filters, page, pageSize } = state
  const params = new URLSearchParams()
  if (filters.query.trim()) params.set('q', filters.query.trim())
  if (filters.majorHead) params.set('major', filters.majorHead)
  if (filters.majorHead && filters.minorHead) params.set('minor', filters.minorHead)
  for (const tag of filters.tags) params.append('tag', tag)
  if (filters.uploadedBy.trim()) params.set('by', filters.uploadedBy.trim())
  if (filters.fromDate) params.set('from', toUrlDate(filters.fromDate))
  if (filters.toDate) params.set('to', toUrlDate(filters.toDate))
  if (pageSize !== DEFAULT_PAGE_SIZE) params.set('size', String(pageSize))
  if (page > 1) params.set('page', String(page))
  return params
}

/** True when any filter (ignoring paging) is set. */
export function hasActiveFilters(filters: SearchFormValues): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.majorHead !== '' ||
    filters.minorHead !== '' ||
    filters.tags.length > 0 ||
    filters.uploadedBy.trim() !== '' ||
    filters.fromDate !== undefined ||
    filters.toDate !== undefined
  )
}

/** Stable identity of the filter part of the state (paging excluded). */
export function filtersKey(filters: SearchFormValues): string {
  return serializeSearchState({ filters, page: 1, pageSize: DEFAULT_PAGE_SIZE }).toString()
}
