import type { DocumentRecord } from '@/schemas/api/search'
import { parseDocumentDate } from '@/utils/date'

/**
 * Figures shown in the "Insights" card, derived ONLY from rows the page actually holds.
 *
 * The document service has no analytics endpoint and no upload timestamp, so nothing here is a
 * backend statistic: it is a count over the loaded rows (plus the server's own match total, which
 * is real). `scope` says whether those rows are everything that matched or just one page, so the
 * card can word itself honestly.
 */
export interface SearchInsights {
  /** Matches reported by the server, or the number of rows loaded when it reports none. */
  documents: number
  /** Rows the figures below were counted over. */
  sampleSize: number
  /** 'all': the loaded rows are every match. 'page': there are more matches than rows loaded. */
  scope: 'all' | 'page'
  /** Distinct categories (Personal / Professional) among the loaded rows. */
  categories: string[]
  /** Distinct tags (case-insensitive) among the loaded rows, first spelling kept. */
  tags: string[]
  /** The most recent document date among the loaded rows, when any row has a readable one. */
  latestDocumentDate: Date | undefined
}

/**
 * @param total       the server's match count, if it reports one
 * @param mayHaveMore whether matches exist beyond `rows` (the caller knows the page size and page number)
 */
export function computeInsights(
  rows: readonly DocumentRecord[],
  total: number | undefined,
  mayHaveMore: boolean,
): SearchInsights {
  // An optimistic row is not server data yet.
  const confirmed = rows.filter((row) => !row.pending)
  const categories = new Set<string>()
  const tags = new Map<string, string>()
  let latest: Date | undefined

  for (const row of confirmed) {
    const major = row.majorHead?.trim()
    if (major) categories.add(major)
    for (const tag of row.tags) {
      const clean = tag.trim()
      if (clean && !tags.has(clean.toLowerCase())) tags.set(clean.toLowerCase(), clean)
    }
    const date = row.documentDate ? parseDocumentDate(row.documentDate) : undefined
    if (date && (!latest || date > latest)) latest = date
  }

  const documents = total ?? confirmed.length
  return {
    documents,
    sampleSize: confirmed.length,
    scope: mayHaveMore ? 'page' : 'all',
    categories: [...categories].sort((a, b) => a.localeCompare(b)),
    tags: [...tags.values()].sort((a, b) => a.localeCompare(b)),
    latestDocumentDate: latest,
  }
}
