import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import { isApiError } from '@/services/errors'
import { fetchDocumentCount, fetchRecentDocuments, monthKey, type CountScope } from '@/services/dashboardService'

export const RECENT_DOCUMENT_LIMIT = 5

/** Same policy as search: one retry for transient failures only. */
const retryTransient = (failureCount: number, error: unknown) =>
  failureCount < 1 && isApiError(error) && ['network', 'timeout', 'server'].includes(error.kind)

/** One figure. `data` is `null` when the server reported no total (shown as "unavailable"). */
export function useDocumentCount(scope: CountScope) {
  const { isAuthenticated } = useAuth()
  const [now] = useState(() => new Date())
  return useQuery({
    queryKey: queryKeys.documents.dashboardCount(scope, scope === 'month' ? monthKey(now) : 'all'),
    queryFn: ({ signal }) => fetchDocumentCount(scope, now, signal),
    enabled: isAuthenticated,
    staleTime: 30_000,
    retry: retryTransient,
  })
}

export function useRecentDocuments(limit: number = RECENT_DOCUMENT_LIMIT) {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: queryKeys.documents.dashboardRecent(limit),
    queryFn: ({ signal }) => fetchRecentDocuments(limit, signal),
    enabled: isAuthenticated,
    staleTime: 30_000,
    retry: retryTransient,
  })
}
