import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { CACHED_RETRY_INTERVAL_MS } from '@/constants/offline'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import type { SearchResultPage } from '@/schemas/api/search'
import { isApiError } from '@/services/errors'
import { loadSearchPage, saveSearchPage } from '@/services/searchCache'
import { buildSearchRequest } from '@/services/searchRequest'
import { searchDocuments } from '@/services/searchService'
import type { SearchState } from '@/utils/searchParams'

/** A page of results plus where it came from. */
export type SearchQueryData = SearchResultPage &
  (
    | { source: 'network'; cachedAt?: undefined }
    /** Restored from the offline cache because the server could not be reached. */
    | { source: 'cache'; cachedAt: number }
  )

/** Failures that mean "the server could not be reached", as opposed to "it said no". */
export function isConnectivityError(error: unknown): boolean {
  return isApiError(error) && (error.kind === 'network' || error.kind === 'timeout')
}

/**
 * One page of search results for the applied filters.
 *
 * - The request is derived from `state`, so the TanStack Query cache is keyed
 *   by exactly what is sent; returning to a visited page is instant.
 * - `placeholderData: keepPreviousData` keeps the old rows on screen while the
 *   next page loads (`isPlaceholderData` tells the UI to dim them), so paging
 *   does not flash skeletons.
 * - A stale request is aborted when the filters or page change.
 * - Every server-confirmed page is saved to IndexedDB. If the server cannot be
 *   reached, the saved copy of the same request (same user, not expired) is
 *   returned with `source: 'cache'` instead of an error. Such data is treated
 *   as stale immediately and re-tried periodically, so the live results replace
 *   it as soon as connectivity returns (also on the browser's `online` event).
 * - `networkMode: 'always'` lets the query run while the browser reports
 *   "offline" (the default would pause it, showing nothing at all).
 * - Only transient failures are retried once; a rejected request or an
 *   unrecognised response would fail identically again.
 */
export function useDocumentSearch(state: SearchState) {
  const { isAuthenticated, session } = useAuth()
  const owner = session?.mobileNumber
  const request = useMemo(
    () => buildSearchRequest(state.filters, state.page, state.pageSize),
    [state.filters, state.page, state.pageSize],
  )

  const query = useQuery<SearchQueryData>({
    queryKey: queryKeys.documents.search(request),
    queryFn: async ({ signal }) => {
      try {
        const page = await searchDocuments(request, signal)
        if (owner) void saveSearchPage(owner, request, page) // fire and forget; never blocks or throws
        return { ...page, source: 'network' }
      } catch (error) {
        if (owner && isConnectivityError(error)) {
          const saved = await loadSearchPage(owner, request)
          if (saved) return { ...saved.page, source: 'cache', cachedAt: saved.savedAt }
        }
        throw error
      }
    },
    enabled: isAuthenticated,
    networkMode: 'always',
    // With networkMode 'always' TanStack stops refetching on reconnect by default; this is what brings live data back.
    refetchOnReconnect: true,
    staleTime: (q) => (q.state.data?.source === 'cache' ? 0 : 30_000),
    refetchInterval: (q) => (q.state.data?.source === 'cache' ? CACHED_RETRY_INTERVAL_MS : false),
    placeholderData: keepPreviousData,
    retry: (failureCount, error) =>
      failureCount < 1 && isApiError(error) && ['network', 'timeout', 'server'].includes(error.kind),
  })

  return { ...query, request }
}
