import { env } from '@/config/env'
import { ApiError } from '@/services/errors'
import { describeShapeJson, isRecord } from '@/utils/shape'

/**
 * Response adapter for POST /searchDocumentEntry.
 *
 * THE SEARCH RESPONSE HAS NEVER BEEN OBSERVED (the Postman collection holds no
 * saved responses and a login needs a registered number; API doc §2.4). This
 * file is the one place that knows about the response layout, so confirming it
 * is a change to the constants below and nothing else.
 *
 * Rules it follows:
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
}

/** A key the deployer named in the environment, or "unmapped" (`null`). */
const configured = (key: string | undefined): readonly string[] | null => (key ? [key] : null)

export const ROW_FIELD_KEYS: RowFieldKeys = {
  // Unknown until a real row is seen; mapped only when named in the environment
  // (VITE_SEARCH_ID_KEY / VITE_SEARCH_FILE_NAME_KEY / VITE_SEARCH_FILE_URL_KEY).
  id: configured(env.searchFieldKeys.id),
  fileName: configured(env.searchFieldKeys.fileName),
  fileUrl: configured(env.searchFieldKeys.fileUrl),
  majorHead: ['major_head'],
  minorHead: ['minor_head'],
  documentDate: ['document_date'],
  remarks: ['document_remarks'],
  tags: ['tags'],
  uploadedBy: ['uploaded_by', 'user_id'],
}

/**
 * Where the total row count lives (assumption A-16/A-23). `start`/`length` are
 * DataTables parameter names, so DataTables' `recordsFiltered` (count after
 * filtering) then `recordsTotal` are tried. When neither is present the total
 * is simply unknown and pagination falls back to next/previous only.
 */
const TOTAL_KEYS = ['recordsFiltered', 'recordsTotal'] as const

export interface DocumentRecord {
  /**
   * Stable key for React and row selection. It is the server id only when the
   * id field is mapped; otherwise it is positional (`row-<offset>`) and is
   * NEVER presented as a document id.
   */
  key: string
  id: string | undefined
  fileName: string | undefined
  fileUrl: string | undefined
  majorHead: string | undefined
  minorHead: string | undefined
  /** Exactly as the server sent it; format with `formatDocumentDate`. */
  documentDate: string | undefined
  remarks: string | undefined
  tags: string[]
  uploadedBy: string | undefined
}

export interface SearchResultPage {
  rows: DocumentRecord[]
  /** Total rows matching the filters, or `undefined` if the server did not say. */
  total: number | undefined
  /** Row keys present in the response that no field above consumed (diagnostic). */
  unmappedKeys: string[]
  /** Masked structure of the first row (diagnostic; keys and types only). */
  sampleShape: string | undefined
}

function unexpected(message: string, raw: unknown): ApiError {
  return new ApiError('unexpected-response', message, { details: describeShapeJson(raw) })
}

function pick(row: Record<string, unknown>, keys: readonly string[] | null): unknown {
  if (!keys) return undefined
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key]
  }
  return undefined
}

function toText(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function toTags(value: unknown, sample: unknown): string[] {
  if (value === undefined || value === '') return []
  if (!Array.isArray(value)) throw unexpected('Document tags came back in an unrecognised format.', sample)
  const tags: string[] = []
  for (const item of value) {
    const name = typeof item === 'string' ? item : isRecord(item) ? item.tag_name : undefined
    if (typeof name !== 'string') {
      throw unexpected('Document tags came back in an unrecognised format.', sample)
    }
    if (name.trim()) tags.push(name.trim())
  }
  return tags
}

function extractEnvelope(raw: unknown): { list: unknown[]; total: number | undefined } | undefined {
  if (Array.isArray(raw)) return { list: raw, total: undefined }
  if (isRecord(raw) && Array.isArray(raw.data)) {
    const total = TOTAL_KEYS.map((key) => raw[key]).find(
      (v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0,
    )
    return { list: raw.data, total }
  }
  return undefined
}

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
  const envelope = extractEnvelope(raw)
  if (!envelope) {
    throw unexpected('The search results came back in an unrecognised format.', raw)
  }

  const { list, total } = envelope
  const sample = list.slice(0, 1)
  const records: Omit<DocumentRecord, 'key'>[] = []
  const unmapped = new Set<string>()
  let recognisedFields = 0

  for (const item of list) {
    if (!isRecord(item)) throw unexpected('A search result row was not an object.', sample)

    const record: Omit<DocumentRecord, 'key'> = {
      id: toText(pick(item, keys.id)),
      fileName: toText(pick(item, keys.fileName)),
      fileUrl: toText(pick(item, keys.fileUrl)),
      majorHead: toText(pick(item, keys.majorHead)),
      minorHead: toText(pick(item, keys.minorHead)),
      documentDate: toText(pick(item, keys.documentDate)),
      remarks: toText(pick(item, keys.remarks)),
      tags: toTags(pick(item, keys.tags), sample),
      uploadedBy: toText(pick(item, keys.uploadedBy)),
    }
    recognisedFields += Object.entries(record).filter(([, v]) =>
      Array.isArray(v) ? v.length > 0 : v !== undefined,
    ).length
    for (const key of Object.keys(item)) if (!consumed.has(key)) unmapped.add(key)
    records.push(record)
  }

  // Rows exist but not a single known field was found in any of them: the
  // layout is not what this adapter was written for. Show the structure
  // instead of a table of blanks.
  if (records.length > 0 && recognisedFields === 0) {
    throw unexpected('The search results did not contain any recognised document fields.', sample)
  }

  const ids = records.map((r) => r.id)
  const idsUsable = ids.every((id) => id !== undefined) && new Set(ids).size === ids.length

  return {
    rows: records.map((record, index) => ({
      ...record,
      key: idsUsable && record.id ? record.id : `row-${start + index}`,
    })),
    total,
    unmappedKeys: [...unmapped].sort(),
    sampleShape: list.length > 0 ? describeShapeJson(list[0]) : undefined,
  }
}
