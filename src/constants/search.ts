/** Page sizes offered in the results footer. The first is the default (Postman uses `length: 10`). */
export const PAGE_SIZES = [10, 25, 50, 100] as const
export const DEFAULT_PAGE_SIZE: number = PAGE_SIZES[0]

/**
 * Upper bound the UI will ever send as `length`. The server's real maximum is
 * unknown (API doc §2.4), so this is deliberately modest; the virtualised
 * 1,000+ row work (Phase 6) will revisit it once the limit is measured.
 */
export const MAX_PAGE_SIZE = 100

export const SEARCH_LIMITS = {
  maxQueryLength: 200,
  maxTags: 20,
  maxTagLength: 50,
} as const
