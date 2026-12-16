/**
 * Offline search cache policy.
 *
 * - `CACHE_SCHEMA_VERSION` must be bumped whenever the stored shape (or the
 *   meaning of a stored field) changes; entries written by another version are
 *   discarded on read instead of being misread.
 * - Entries older than the TTL are not served: stale metadata is worse than an
 *   honest "no saved results".
 * - The store keeps only the most recent entries, so it cannot grow unbounded.
 */
export const OFFLINE_DB_NAME = 'dms-offline'
/** IndexedDB schema version (object stores / indexes); see `upgrade` in searchCache.ts. */
export const OFFLINE_DB_VERSION = 1
/** Version of the stored record layout. */
export const CACHE_SCHEMA_VERSION = 1
export const SEARCH_CACHE_TTL_MS = 24 * 60 * 60 * 1000
export const SEARCH_CACHE_MAX_ENTRIES = 30
/** While showing saved results, how often to try the network again. Rare, because the server limits calls. */
export const CACHED_RETRY_INTERVAL_MS = 5 * 60_000
