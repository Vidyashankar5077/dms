import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import { fetchDocumentCount, fetchRecentDocuments, monthKey, type CountScope } from '@/services/dashboardService'

export const RECENT_DOCUMENT_LIMIT = 5

/**
 * How long figures are reused before the dashboard asks again. Each visit costs several calls and the
 * server limits them. An upload still refreshes them at once, by invalidating the document queries.
 */
export const DASHBOARD_STALE_MS = 5 * 60_000

/** One figure. `data` is `null` when the server reported no total (shown as "unavailable"). */
export function useDocumentCount(scope: CountScope) {
  const { isAuthenticated } = useAuth()
  const [now] = useState(() => new Date())
  return useQuery({
    queryKey: queryKeys.documents.dashboardCount(scope, scope === 'month' ? monthKey(now) : 'all'),
    queryFn: ({ signal }) => fetchDocumentCount(scope, now, signal),
    enabled: isAuthenticated,
    staleTime: DASHBOARD_STALE_MS,
  })
}

export function useRecentDocuments(limit: number = RECENT_DOCUMENT_LIMIT) {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: queryKeys.documents.dashboardRecent(limit),
    queryFn: ({ signal }) => fetchRecentDocuments(limit, signal),
    enabled: isAuthenticated,
    staleTime: DASHBOARD_STALE_MS,
  })
}
