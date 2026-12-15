import { z } from 'zod'
import { searchRequestSchema, searchResultPageSchema } from '@/schemas/api/search'

/**
 * One persisted search page. Everything read back from IndexedDB is parsed with
 * this schema: the database is outside the app's control (another tab, an older
 * build, devtools, corruption), so a stored value is never trusted.
 */
export const cachedSearchEntrySchema = z.object({
  /** `owner` + request identity; the store's key. */
  id: z.string().min(1),
  /** Whose results these are (mobile number); never served to anyone else. */
  owner: z.string().min(1),
  /** `CACHE_SCHEMA_VERSION` at write time. */
  version: z.number().int(),
  /** Epoch milliseconds. */
  savedAt: z.number().int().nonnegative(),
  request: searchRequestSchema,
  page: searchResultPageSchema,
})

export type CachedSearchEntry = z.infer<typeof cachedSearchEntrySchema>
