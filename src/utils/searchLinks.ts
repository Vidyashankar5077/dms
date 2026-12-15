import { ROUTES } from '@/constants/routes'
import type { SearchFormValues } from '@/schemas/search'
import { DEFAULT_SEARCH_STATE, EMPTY_FILTERS, serializeSearchState } from './searchParams'

/** A `/search` address that opens with the given filters already applied. */
export function searchPath(filters: Partial<SearchFormValues> = {}): string {
  const query = serializeSearchState({
    ...DEFAULT_SEARCH_STATE,
    filters: { ...EMPTY_FILTERS, ...filters },
  }).toString()
  return query ? `${ROUTES.search}?${query}` : ROUTES.search
}
