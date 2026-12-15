/**
 * Page sizes offered in the results footer. The first is the default (Postman
 * uses `length: 10`). Sizes above `API_MAX_LENGTH` are fetched as several
 * requests (see `splitSearchRequest`) and shown in one virtualised list.
 */
export const PAGE_SIZES = [10, 25, 50, 100, 250, 500, 1000] as const
export const DEFAULT_PAGE_SIZE: number = PAGE_SIZES[0]

/** Largest page the UI will show at once. */
export const MAX_PAGE_SIZE = 1000

/**
 * Largest `length` ever sent in ONE HTTP request. The server's real maximum is
 * unknown (API doc §2.4, A-24), so a bigger page is assembled from several
 * requests of at most this size instead of trusting an untested `length`.
 */
export const API_MAX_LENGTH = 100

/** Requests of one large page that may be in flight together. */
export const PAGE_FETCH_CONCURRENCY = 4

/**
 * Above this many rows the results are windowed (only the visible rows are in
 * the DOM). Small pages render normally: no inner scroll area, no overhead.
 */
export const VIRTUALIZE_ABOVE = 50

export const SEARCH_LIMITS = {
  maxQueryLength: 200,
  maxTags: 20,
  maxTagLength: 50,
} as const
