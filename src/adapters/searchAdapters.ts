import { env } from '@/config/env'
import { parseResponse } from '@/schemas/api/parse'
import { rowTagsSchema, searchEnvelopeSchema, searchRowSchema, textFieldSchema } from '@/schemas/api/responses'
import { searchResultPageSchema, type DocumentRecord, type SearchResultPage } from '@/schemas/api/search'
import { ApiError } from '@/services/errors'
import { describeShapeJson } from '@/utils/shape'

export type { DocumentRecord, SearchResultPage }

/**
 * Response adapter for POST /searchDocumentEntry.
 *
 * THE SEARCH RESPONSE HAS NEVER BEEN OBSERVED (the Postman collection holds no
 * saved responses and a login needs a registered number; API doc §2.4). This
 * file is the one place that knows about the response layout, so confirming it
 * is a change to the constants below and nothing else.
 *
 * Rules it follows:
 *  - Every layer is validated with Zod (`schemas/api/responses.ts`): the
 *    envelope, each row, each tag list, and finally the adapter's own output
 *    (`searchResultPageSchema`).
 *  - It never invents data. A field that cannot be located is `undefined` and
 *    the UI shows nothing for it; ids, file names and file URLs are NOT mapped
 *    at all until a real row shows their key names (`null` below).
 *  - It fails closed. If the envelope or the rows are not recognised, it throws
 *    `ApiError('unexpected-response')` carrying the masked structure (keys and
 *    types only, never values) so a real sample can be reported safely.
 */

/**
 * Where each field lives in a row (assumption A-22). The recognised names are
 * the ones the same API uses in its upload request, on the guess that rows
 * echo them. `null` = key name unknown; the field is left unmapped.
 */
export interface RowFieldKeys {
  id: readonly string[] | null
  fileName: readonly string[] | null
  fileUrl: readonly string[] | null
  majorHead: readonly string[] | null
  minorHead: readonly string[] | null
  documentDate: readonly string[] | null
  remarks: readonly string[] | null
  tags: readonly string[] | null
  uploadedBy: readonly string[] | null
  uploadedAt: readonly string[] | null
}

/** A key the deployer named in the environment, or "unmapped" (`null`). */
const configured = (key: string | undefined): readonly string[] | null => (key ? [key] : null)

export const ROW_FIELD_KEYS: RowFieldKeys = {
  // From the environment: `document_id` and `file_url` by default (verified 2026-12-16);
  // real rows have no file-name field, so that one is mapped only when named.
  id: configured(env.searchFieldKeys.id),
  fileName: configured(env.searchFieldKeys.fileName),
  fileUrl: configured(env.searchFieldKeys.fileUrl),
  majorHead: ['major_head'],
  minorHead: ['minor_head'],
  documentDate: ['document_date'],
  remarks: ['document_remarks'],
  tags: ['tags'],
  uploadedBy: ['uploaded_by', 'user_id'],
  uploadedAt: ['upload_time'],
}

// Where the total row count lives (assumption A-16/A-23): DataTables'
// `recordsFiltered` then `recordsTotal`; see `searchEnvelopeSchema`. When
// neither is present the total is unknown and pagination falls back to
// next/previous only.

function pick(row: Record<string, unknown>, keys: readonly string[] | null): unknown {
  if (!keys) return undefined
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key]
  }
  return undefined
}

const text = (value: unknown): string | undefined => textFieldSchema.parse(value)

function consumedKeys(keys: RowFieldKeys): ReadonlySet<string> {
  return new Set(Object.values(keys).flatMap((list) => (list ? [...list] : [])))
}

/**
 * @param raw   the response body (already past the `status:false` check)
 * @param start the request's row offset, used only to build positional keys
 */
export function adaptSearchResponse(
  raw: unknown,
  start: number,
  keys: RowFieldKeys = ROW_FIELD_KEYS,
): SearchResultPage {
  const consumed = consumedKeys(keys)
  const { list, total } = parseResponse(
    searchEnvelopeSchema,
    raw,
    'The search results came back in an unrecognised format.',
  )

  const sample = list.slice(0, 1)
  const records: Omit<DocumentRecord, 'key'>[] = []
  const unmapped = new Set<string>()
  let recognisedFields = 0

  for (const item of list) {
    const row = parseResponse(searchRowSchema, item, 'A search result row was not an object.', sample)
    const tags = parseResponse(
      rowTagsSchema,
      pick(row, keys.tags),
      'Document tags came back in an unrecognised format.',
      sample,
    )

    const record: Omit<DocumentRecord, 'key'> = {
      id: text(pick(row, keys.id)),
      fileName: text(pick(row, keys.fileName)),
      fileUrl: text(pick(row, keys.fileUrl)),
      majorHead: text(pick(row, keys.majorHead)),
      minorHead: text(pick(row, keys.minorHead)),
      documentDate: text(pick(row, keys.documentDate)),
      remarks: text(pick(row, keys.remarks)),
      tags,
      uploadedBy: text(pick(row, keys.uploadedBy)),
      uploadedAt: text(pick(row, keys.uploadedAt)),
    }
    recognisedFields += Object.values(record).filter((v) => (Array.isArray(v) ? v.length > 0 : v !== undefined)).length
    for (const key of Object.keys(row)) if (!consumed.has(key)) unmapped.add(key)
    records.push(record)
  }

  // Rows exist but not a single known field was found in any of them: the
  // layout is not what this adapter was written for. Show the structure
  // instead of a table of blanks.
  if (records.length > 0 && recognisedFields === 0) {
    throw new ApiError('unexpected-response', 'The search results did not contain any recognised document fields.', {
      details: describeShapeJson(sample),
    })
  }

  const ids = records.map((r) => r.id)
  const idsUsable = ids.every((id) => id !== undefined) && new Set(ids).size === ids.length

  // Last line of defence: the adapter's own output must satisfy the schema the
  // UI and the offline cache rely on.
  return searchResultPageSchema.parse({
    rows: records.map((record, index) => ({
      ...record,
      key: idsUsable && record.id ? record.id : `row-${start + index}`,
    })),
    total,
    unmappedKeys: [...unmapped].sort(),
    sampleShape: list.length > 0 ? describeShapeJson(list[0]) : undefined,
  })
}

/**
 * Joins the pages of one large request (see `splitSearchRequest`) back into a
 * single page. The first page that reports a total supplies it.
 */
export function mergeSearchPages(pages: readonly SearchResultPage[]): SearchResultPage {
  return {
    rows: pages.flatMap((page) => page.rows),
    total: pages.find((page) => page.total !== undefined)?.total,
    unmappedKeys: [...new Set(pages.flatMap((page) => page.unmappedKeys))].sort(),
    sampleShape: pages.find((page) => page.sampleShape !== undefined)?.sampleShape,
  }
}
