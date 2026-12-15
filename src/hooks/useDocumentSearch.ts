import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import { isApiError } from '@/services/errors'
import { buildSearchRequest } from '@/services/searchRequest'
import { searchDocuments } from '@/services/searchService'
import type { SearchState } from '@/utils/searchParams'

/**
 * One page of search results for the applied filters.
 *
 * - The request is derived from `state`, so the TanStack Query cache is keyed
 *   by exactly what is sent; returning to a visited page is instant.
 * - `placeholderData: keepPreviousData` keeps the old rows on screen while the
 *   next page loads (`isPlaceholderData` tells the UI to dim them), so paging
 *   does not flash skeletons.
 * - A stale request is aborted when the filters or page change.
 * - Only transient failures are retried once; a rejected request or an
 *   unrecognised response would fail identically again.
 */
export function useDocumentSearch(state: SearchState) {
  const { isAuthenticated } = useAuth()
  const request = useMemo(
    () => buildSearchRequest(state.filters, state.page, state.pageSize),
    [state.filters, state.page, state.pageSize],
  )

  const query = useQuery({
    queryKey: queryKeys.documents.search(request),
    queryFn: ({ signal }) => searchDocuments(request, signal),
    enabled: isAuthenticated,
    placeholderData: keepPreviousData,
    retry: (failureCount, error) =>
      failureCount < 1 && isApiError(error) && ['network', 'timeout', 'server'].includes(error.kind),
  })

  return { ...query, request }
}
