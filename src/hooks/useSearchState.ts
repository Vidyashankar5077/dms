import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { SearchFormValues } from '@/schemas/search'
import {
  DEFAULT_SEARCH_STATE,
  parseSearchParams,
  serializeSearchState,
  type SearchState,
} from '@/utils/searchParams'

/**
 * Search filters and paging, stored in the URL query string so the state
 * survives refresh and back/forward navigation and can be shared as a link.
 */
export function useSearchState() {
  const [params, setParams] = useSearchParams()
  const paramsKey = params.toString()
  // Re-derive only when the query string really changes (params identity is unstable).
  const state = useMemo(() => parseSearchParams(new URLSearchParams(paramsKey)), [paramsKey])

  const commit = useCallback(
    (next: SearchState, options?: { replace?: boolean }) =>
      setParams(serializeSearchState(next), { replace: options?.replace ?? false }),
    [setParams],
  )

  /** Applying filters always returns to the first page. */
  const applyFilters = useCallback(
    (filters: SearchFormValues) => commit({ ...state, filters, page: 1 }),
    [commit, state],
  )
  const setPage = useCallback((page: number) => commit({ ...state, page }), [commit, state])
  /** A different page size makes the old page number meaningless, so go back to page 1. */
  const setPageSize = useCallback(
    (pageSize: number) => commit({ ...state, pageSize, page: 1 }),
    [commit, state],
  )
  const clear = useCallback(
    () => commit({ ...DEFAULT_SEARCH_STATE, pageSize: state.pageSize }),
    [commit, state.pageSize],
  )

  return { state, applyFilters, setPage, setPageSize, clear }
}
