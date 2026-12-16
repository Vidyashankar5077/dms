import { z } from 'zod'
import { API_MAX_LENGTH, MAX_PAGE_SIZE } from '@/constants/search'

/** YYYY-MM-DD or empty: the format the search endpoint filters by (verified 2026-12-16). */
const dateParam = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/)

const searchRequestShape = {
  major_head: z.string(),
  minor_head: z.string(),
  /** YYYY-MM-DD or empty. */
  from_date: dateParam,
  to_date: dateParam,
  tags: z.array(z.object({ tag_name: z.string().min(1) })),
  /** Optional filter (value semantics unverified, API doc §2.4); empty unless the user sets "Uploaded by". */
  uploaded_by: z.string(),
  /** Row offset (not a page number; assumption A-10). */
  start: z.number().int().min(0),
  filterId: z.string(),
  search: z.object({ value: z.string() }),
}

/**
 * One PAGE of results as the UI asks for it (up to `MAX_PAGE_SIZE` rows). This
 * is also the identity of the query in the TanStack cache and the offline cache.
 * Key names are exactly those of the Postman collection; an empty string means
 * "no filter" (assumption A-11).
 */
export const searchRequestSchema = z.object({
  ...searchRequestShape,
  length: z.number().int().min(1).max(MAX_PAGE_SIZE),
})

/** The body of ONE HTTP request to POST /searchDocumentEntry (`length` ≤ `API_MAX_LENGTH`). */
export const searchApiRequestSchema = z.object({
  ...searchRequestShape,
  length: z.number().int().min(1).max(API_MAX_LENGTH),
})

export type SearchRequest = z.infer<typeof searchRequestSchema>
export type SearchApiRequest = z.infer<typeof searchApiRequestSchema>

/**
 * A document row as the UI uses it (the adapter's output, and what the offline
 * cache stores and re-validates on read).
 */
export const documentRecordSchema = z.object({
  /**
   * Stable key for React and row selection. It is the server id only when the
   * id field is mapped; otherwise it is positional (`row-<offset>`) and is
   * NEVER presented as a document id.
   */
  key: z.string().min(1),
  id: z.string().optional(),
  fileName: z.string().optional(),
  fileUrl: z.string().optional(),
  majorHead: z.string().optional(),
  minorHead: z.string().optional(),
  /** Exactly as the server sent it; format with `formatDocumentDate`. */
  documentDate: z.string().optional(),
  remarks: z.string().optional(),
  tags: z.array(z.string()),
  uploadedBy: z.string().optional(),
  /** When the document was uploaded (the server's `upload_time`), exactly as sent. Used only to order rows. */
  uploadedAt: z.string().optional(),
  /**
   * True for a row added optimistically by an upload that the server has not
   * confirmed yet. Never present in server data and never persisted.
   */
  pending: z.boolean().optional(),
})

export const searchResultPageSchema = z.object({
  rows: z.array(documentRecordSchema),
  /** Total rows matching the filters, or `undefined` if the server did not say. */
  total: z.number().int().nonnegative().optional(),
  /** Row keys present in the response that no field consumed (diagnostic). */
  unmappedKeys: z.array(z.string()),
  /** Masked structure of the first row (diagnostic; keys and types only). */
  sampleShape: z.string().optional(),
})

export type DocumentRecord = z.infer<typeof documentRecordSchema>
export type SearchResultPage = z.infer<typeof searchResultPageSchema>
