import type { DocumentRecord } from '@/adapters/searchAdapters'
import { API_MAX_LENGTH } from '@/constants/search'
import type { SearchFormValues } from '@/schemas/search'
import { buildSearchRequest } from './searchRequest'
import { searchDocuments } from './searchService'

/** Upper bound on rows gathered for "download all", so one click cannot fetch an unbounded list. */
export const MAX_COLLECTED_ROWS = 5000

export interface CollectProgress {
  collected: number
  total: number | undefined
}

export interface CollectedResults {
  rows: DocumentRecord[]
  /** True when more results exist than were collected (the cap was reached). */
  truncated: boolean
}

/**
 * Fetches EVERY page of results for the filters (the visible page is only one
 * slice), using the same server-side paging as the table (newest upload first). Stops on a short
 * page, when the reported total is reached, or at the cap.
 */
export async function collectAllResults(
  filters: SearchFormValues,
  {
    signal,
    onProgress,
    maxRows = MAX_COLLECTED_ROWS,
    pageSize = API_MAX_LENGTH,
  }: {
    signal?: AbortSignal
    onProgress?: (progress: CollectProgress) => void
    maxRows?: number
    pageSize?: number
  } = {},
): Promise<CollectedResults> {
  const rows: DocumentRecord[] = []
  let knownTotal: number | undefined
  for (let page = 1; ; page += 1) {
    // The first page learns the total; the later ones reuse it instead of probing again.
    const result = await searchDocuments(buildSearchRequest(filters, page, pageSize), signal, { total: knownTotal })
    knownTotal ??= result.total
    rows.push(...result.rows)
    onProgress?.({ collected: rows.length, total: result.total })

    const reachedTotal = result.total !== undefined && rows.length >= result.total
    if (result.rows.length < pageSize || reachedTotal) return { rows, truncated: false }
    if (rows.length >= maxRows) return { rows: rows.slice(0, maxRows), truncated: true }
  }
}
