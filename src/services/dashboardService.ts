import type { DocumentRecord } from '@/adapters/searchAdapters'
import type { SearchFormValues } from '@/schemas/search'
import { buildSearchRequest } from './searchRequest'
import { searchDocuments, fetchSearchPage } from './searchService'

/**
 * Dashboard figures.
 *
 * The backend has NO statistics endpoint. Every number here is derived from the
 * one endpoint that exists, POST /searchDocumentEntry, by asking for a single
 * row and reading the total the server reports for the filter. When the
 * server reports no total, the figure is "unavailable" (`null`): it is never
 * estimated from the page size or filled with a sample value.
 */

export type CountScope = 'total' | 'personal' | 'professional' | 'month'

const NO_FILTERS: SearchFormValues = { query: '', majorHead: '', minorHead: '', tags: [], uploadedBy: '' }

export function filtersForScope(scope: CountScope, now: Date): SearchFormValues {
  switch (scope) {
    case 'total':
      return NO_FILTERS
    case 'personal':
      return { ...NO_FILTERS, majorHead: 'Personal' }
    case 'professional':
      return { ...NO_FILTERS, majorHead: 'Professional' }
    case 'month':
      // The API filters on the document's own date (`document_date`), not on when it was uploaded.
      return { ...NO_FILTERS, fromDate: new Date(now.getFullYear(), now.getMonth(), 1), toDate: now }
  }
}

/** `yyyy-MM`, used to key the monthly figure so it is re-asked when the month rolls over. */
export function monthKey(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Number of documents matching the scope, or `null` when the server did not
 * report a total. An empty first page is a genuine zero.
 */
export async function fetchDocumentCount(scope: CountScope, now: Date, signal?: AbortSignal): Promise<number | null> {
  // A count needs only the total, so the plain one-row request is used (no newest-first reading).
  const page = await fetchSearchPage(buildSearchRequest(filtersForScope(scope, now), 1, 1), signal)
  if (page.total !== undefined) return page.total
  return page.rows.length === 0 ? 0 : null
}

/** The `limit` most recently uploaded documents, newest first (no filters). */
export async function fetchRecentDocuments(limit: number, signal?: AbortSignal): Promise<DocumentRecord[]> {
  const page = await searchDocuments(buildSearchRequest(NO_FILTERS, 1, limit), signal)
  return page.rows.slice(0, limit)
}
