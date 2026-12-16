import { adaptSearchResponse, mergeSearchPages, type SearchResultPage } from '@/adapters/searchAdapters'
import { PAGE_FETCH_CONCURRENCY } from '@/constants/search'
import { sortNewestFirst } from '@/lib/newestFirst'
import type { SearchApiRequest, SearchRequest } from '@/schemas/api/search'
import { apiClient } from './apiClient'
import { splitSearchRequest } from './searchRequest'

/** POST /searchDocumentEntry for ONE request of at most `API_MAX_LENGTH` rows. */
async function searchChunk(request: SearchApiRequest, signal?: AbortSignal): Promise<SearchResultPage> {
  const response = await apiClient.post<unknown>('/searchDocumentEntry', request, { signal })
  return adaptSearchResponse(response.data, request.start)
}

/**
 * One page of results in the SERVER'S order (oldest first), starting at `request.start`. Used for
 * counts, and as the building block of `searchDocuments`. A page larger than the per-request maximum is fetched
 * as several consecutive requests, a few at a time, and joined in order:
 *
 *  - the first request decides whether more are needed (a short page, or a
 *    reported total that has been reached, ends the page early);
 *  - requests beyond the reported total are never sent;
 *  - if any request fails, the siblings are cancelled and the whole page fails
 *    (a half-filled page would misreport which rows exist).
 */
export async function fetchSearchPage(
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

/**
 * One page of results, NEWEST UPLOAD FIRST.
 *
 * The API has no sort option and lists documents oldest-first, so without this a new upload would
 * sit at the very end of the last page. Page `n` of size `s` is therefore read from the END of
 * the result set: with `total` rows, rows `total - n*s` up to `total - (n-1)*s` are fetched
 * (the usual chunked fetch) and reversed. The total comes from `options.total` when the caller
 * already knows it, or from a one-row probe request.
 *
 * Without a reported total the end cannot be located, so the server's own order is used.
 */
export async function searchDocuments(
  request: SearchRequest,
  signal?: AbortSignal,
  options: { total?: number } = {},
): Promise<SearchResultPage> {
  const total = options.total ?? (await probeTotal(request, signal))
  if (total === undefined) return fetchSearchPage(request, signal)

  const skipped = request.start // rows already shown on the earlier (newer) pages
  if (skipped >= total) return mergeSearchPages([{ rows: [], total, unmappedKeys: [], sampleShape: undefined }])

  const windowEnd = total - skipped
  const windowStart = Math.max(windowEnd - request.length, 0)
  const window = await fetchSearchPage({ ...request, start: windowStart, length: windowEnd - windowStart }, signal)
  return { ...window, total: window.total ?? total, rows: sortNewestFirst(window.rows) }
}

/** The number of rows matching the request's filters, from a request for one row; `undefined` if unreported. */
async function probeTotal(request: SearchRequest, signal?: AbortSignal): Promise<number | undefined> {
  const probe = await searchChunk({ ...request, start: 0, length: 1 }, signal)
  return probe.total
}
