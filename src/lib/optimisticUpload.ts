import type { QueryClient, QueryKey } from '@tanstack/react-query'
import type { SearchQueryData } from '@/hooks/useDocumentSearch'
import { queryKeys } from '@/lib/queryKeys'
import type { DocumentRecord, SearchRequest } from '@/schemas/api/search'
import type { UploadFormValues } from '@/schemas/upload'
import { formatApiDate } from '@/utils/date'

/**
 * Optimistic cache updates for an upload, and their exact rollback.
 *
 * What is updated, immediately, before the server answers:
 *  1. Cached SEARCH pages that this document would appear in get a "Syncing"
 *     row (and `total + 1`), so navigating to Search shows it at once.
 *  2. Cached TAG SUGGESTION lists gain the document's new tags, so they are
 *     offered in the tag input straight away. (This is the "tag change": the
 *     API has no endpoint to edit tags of an existing document; tags are only
 *     ever created by uploading.)
 *
 * On failure every touched query is restored to the exact snapshot taken
 * beforehand. On success (and failure) `onSettled` invalidates the same
 * queries so the server's truth replaces the guess.
 *
 * The search lists newest upload first (see `searchDocuments`), so the new row is shown first
 * on page 1; the refetch then replaces the guess with the server's row.
 */

export interface OptimisticSnapshot {
  entries: readonly {
    key: QueryKey
    /** The data before this upload touched it. */
    previous: unknown
    /** The data this upload wrote; if it is still there, `previous` is restored verbatim. */
    applied: unknown
    /**
     * If another optimistic update has since changed the same query, restoring
     * `previous` would erase that one too, so only this upload's own change
     * is taken out of the current data instead.
     */
    undo: (current: unknown) => unknown
  }[]
}

export const pendingKey = (uploadId: string) => `pending-${uploadId}`

export function pendingRowFor(values: UploadFormValues, uploadId: string): DocumentRecord {
  return {
    key: pendingKey(uploadId),
    fileName: values.file.name,
    majorHead: values.majorHead,
    minorHead: values.minorHead,
    documentDate: formatApiDate(values.documentDate),
    remarks: values.remarks.trim() === '' ? undefined : values.remarks.trim(),
    tags: [...values.tags],
    pending: true,
  }
}

/**
 * A date as YYYYMMDD, comparable as a string. Accepts the upload format (DD-MM-YYYY) and the
 * search-filter format (YYYY-MM-DD, optionally followed by a time). Empty/invalid → undefined.
 */
function sortableDate(apiDate: string): string | undefined {
  const dayFirst = /^(\d{2})-(\d{2})-(\d{4})$/.exec(apiDate)
  if (dayFirst) return `${dayFirst[3]}${dayFirst[2]}${dayFirst[1]}`
  const yearFirst = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]|$)/.exec(apiDate)
  return yearFirst ? `${yearFirst[1]}${yearFirst[2]}${yearFirst[3]}` : undefined
}

/**
 * Would a document with these values be among the results of `request`?
 * Conservative on purpose: a free-text query or an uploader filter cannot be
 * evaluated client-side, and only the first page can show a new row, so those
 * requests are left alone (the refetch will place the row correctly).
 */
export function requestWouldInclude(request: SearchRequest, row: DocumentRecord): boolean {
  if (request.start !== 0) return false
  if (request.search.value.trim() !== '' || request.uploaded_by !== '') return false
  if (request.major_head !== '' && request.major_head !== row.majorHead) return false
  if (request.minor_head !== '' && request.minor_head !== row.minorHead) return false

  const have = new Set(row.tags.map((tag) => tag.toLowerCase()))
  if (!request.tags.every((tag) => have.has(tag.tag_name.toLowerCase()))) return false

  const date = row.documentDate ? sortableDate(row.documentDate) : undefined
  const from = sortableDate(request.from_date)
  const to = sortableDate(request.to_date)
  if ((from || to) && !date) return false
  if (from && date && date < from) return false
  if (to && date && date > to) return false
  return true
}

/** The page with `row` added at the top; null when this page must not change. */
export function withPendingRow(
  data: SearchQueryData,
  request: SearchRequest,
  row: DocumentRecord,
): SearchQueryData | null {
  if (data.source !== 'network') return null // a saved copy is not live data; leave it alone
  if (!requestWouldInclude(request, row)) return null
  if (data.rows.some((existing) => existing.key === row.key)) return null

  // Keep the page at its requested length: the new row pushes the last one off.
  const rows = [row, ...data.rows].slice(0, request.length)
  return { ...data, rows, total: data.total === undefined ? undefined : data.total + 1 }
}

/** Does a tag suggestion term match this tag? (substring, case-insensitive; unverified server behaviour) */
function termMatches(term: string, tag: string): boolean {
  return tag.toLowerCase().includes(term.toLowerCase())
}

/**
 * Applies the optimistic updates and returns the snapshot needed to undo them.
 * Cancels in-flight fetches of the same queries first, otherwise a response
 * that was already on its way would overwrite the optimistic data.
 */
export async function applyOptimisticUpload(
  queryClient: QueryClient,
  values: UploadFormValues,
  uploadId: string,
): Promise<OptimisticSnapshot> {
  await Promise.all([
    queryClient.cancelQueries({ queryKey: queryKeys.documents.all }),
    queryClient.cancelQueries({ queryKey: queryKeys.tags.all }),
  ])

  const entries: OptimisticSnapshot['entries'][number][] = []
  const row = pendingRowFor(values, uploadId)

  for (const [key, data] of queryClient.getQueriesData<SearchQueryData>({ queryKey: queryKeys.documents.all })) {
    const request = key[2] as SearchRequest | undefined
    if (!data || !request || key[1] !== 'search') continue
    const next = withPendingRow(data, request, row)
    if (next) {
      queryClient.setQueryData(key, next)
      // Read back what the cache really holds (it shares structure with the old data).
      entries.push({
        key,
        previous: data,
        applied: queryClient.getQueryData(key),
        undo: (current) => withoutPendingRow(current, row.key),
      })
    }
  }

  for (const [key, data] of queryClient.getQueriesData<string[]>({ queryKey: queryKeys.tags.all })) {
    const term = key[2]
    if (!data || key[1] !== 'search' || typeof term !== 'string') continue
    const known = new Set(data.map((tag) => tag.toLowerCase()))
    const added = values.tags.filter((tag) => !known.has(tag.toLowerCase()) && termMatches(term, tag))
    if (added.length > 0) {
      queryClient.setQueryData(key, [...added, ...data])
      entries.push({
        key,
        previous: data,
        applied: queryClient.getQueryData(key),
        undo: (current) => (Array.isArray(current) ? current.filter((tag) => !added.includes(tag)) : current),
      })
    }
  }

  return { entries }
}

/** Removes one pending row from a page (and takes its count back off the total). */
export function withoutPendingRow(data: unknown, rowKey: string): unknown {
  const page = data as SearchQueryData | undefined
  if (!page || !Array.isArray(page.rows) || !page.rows.some((row) => row.key === rowKey)) return data
  return {
    ...page,
    rows: page.rows.filter((row) => row.key !== rowKey),
    total: page.total === undefined ? undefined : Math.max(0, page.total - 1),
  }
}

/** Undoes this upload's optimistic changes (and only those). */
export function rollbackOptimisticUpload(queryClient: QueryClient, snapshot: OptimisticSnapshot | undefined): void {
  for (const entry of snapshot?.entries ?? []) {
    const current = queryClient.getQueryData(entry.key)
    if (current === undefined) continue // the query was removed meanwhile (e.g. sign-out); nothing to undo
    queryClient.setQueryData(entry.key, current === entry.applied ? entry.previous : entry.undo(current))
  }
}
