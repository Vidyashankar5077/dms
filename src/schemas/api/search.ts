import { z } from 'zod'
import { MAX_PAGE_SIZE } from '@/constants/search'

/**
 * Body of POST /searchDocumentEntry. Key names are exactly those of the
 * Postman collection. An empty string means "no filter" (the Postman default;
 * assumption A-11).
 */
export const searchRequestSchema = z.object({
  major_head: z.string(),
  minor_head: z.string(),
  /** DD-MM-YYYY or empty (assumption A-5). */
  from_date: z.string().regex(/^(\d{2}-\d{2}-\d{4})?$/),
  to_date: z.string().regex(/^(\d{2}-\d{2}-\d{4})?$/),
  tags: z.array(z.object({ tag_name: z.string().min(1) })),
  /** Not part of the assignment's filters; always sent empty. */
  uploaded_by: z.string(),
  /** Row offset (not a page number; assumption A-10). */
  start: z.number().int().min(0),
  length: z.number().int().min(1).max(MAX_PAGE_SIZE),
  /** Purpose unknown; the Postman example sends an empty string. */
  filterId: z.string(),
  search: z.object({ value: z.string() }),
})

export type SearchRequest = z.infer<typeof searchRequestSchema>
