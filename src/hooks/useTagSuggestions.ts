import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import { searchTags } from '@/services/tagService'

/**
 * Existing-tag suggestions for a (already debounced) search term.
 *
 * - Not requested for an empty term: what the API returns for `term: ""` is
 *   unknown, so it is never relied on.
 * - The in-flight request is aborted when the term changes (via `signal`).
 * - No retries: a failure should immediately fall back to "type your own tag".
 */
export function useTagSuggestions(term: string) {
  const { isAuthenticated } = useAuth()
  const trimmed = term.trim()

  return useQuery({
    queryKey: queryKeys.tags.search(trimmed),
    queryFn: ({ signal }) => searchTags(trimmed, signal),
    enabled: isAuthenticated && trimmed.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  })
}
