import { adaptSearchResponse, mergeSearchPages, type SearchResultPage } from '@/adapters/searchAdapters'
import { PAGE_FETCH_CONCURRENCY } from '@/constants/search'
import type { SearchApiRequest, SearchRequest } from '@/schemas/api/search'
import { apiClient } from './apiClient'
import { splitSearchRequest } from './searchRequest'

/** POST /searchDocumentEntry for ONE request of at most `API_MAX_LENGTH` rows. */
async function searchChunk(request: SearchApiRequest, signal?: AbortSignal): Promise<SearchResultPage> {
  const response = await apiClient.post<unknown>('/searchDocumentEntry', request, { signal })
  return adaptSearchResponse(response.data, request.start)
}

/**
 * One page of results. A page larger than the per-request maximum is fetched
 * as several consecutive requests, a few at a time, and joined in order:
 *
 *  - the first request decides whether more are needed (a short page, or a
 *    reported total that has been reached, ends the page early);
 *  - requests beyond the reported total are never sent;
 *  - if any request fails, the siblings are cancelled and the whole page fails
 *    (a half-filled page would misreport which rows exist).
 */
export async function searchDocuments(
  request: SearchRequest,
  signal?: AbortSignal,
): Promise<SearchResultPage> {
  const [first, ...rest] = splitSearchRequest(request)
  if (!first) return mergeSearchPages([])

  const head = await searchChunk(first, signal)
  const reachedEnd = head.rows.length < first.length || (head.total !== undefined && first.start + head.rows.length >= head.total)
  const wanted = reachedEnd ? [] : rest.filter((chunk) => head.total === undefined || chunk.start < head.total)
  if (wanted.length === 0) return head

  const pages: SearchResultPage[] = [head]
  const inner = new AbortController()
  const forward = () => inner.abort()
  signal?.addEventListener('abort', forward, { once: true })
  try {
    for (let i = 0; i < wanted.length; i += PAGE_FETCH_CONCURRENCY) {
      const batch = wanted.slice(i, i + PAGE_FETCH_CONCURRENCY)
      const results = await Promise.all(
        batch.map((chunk) =>
          searchChunk(chunk, inner.signal).catch((error: unknown) => {
            inner.abort() // stop the sibling requests
            throw error
          }),
        ),
      )
      let ended = false
      results.forEach((page, index) => {
        if (ended) return
        pages.push(page)
        if (page.rows.length < (batch[index]?.length ?? 0)) ended = true // short page: no more rows
      })
      if (ended) break
    }
  } finally {
    signal?.removeEventListener('abort', forward)
  }
  return mergeSearchPages(pages)
}
