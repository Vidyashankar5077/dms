import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  CACHE_SCHEMA_VERSION,
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  SEARCH_CACHE_MAX_ENTRIES,
  SEARCH_CACHE_TTL_MS,
} from '@/constants/offline'
import type { SearchRequest, SearchResultPage } from '@/schemas/api/search'
import { cachedSearchEntrySchema, type CachedSearchEntry } from '@/schemas/cache'

/**
 * Offline cache of recent search pages, in IndexedDB (via `idb`).
 *
 * Contract:
 *  - NEVER throws. Private mode, a blocked or corrupt database, a full disk:
 *    every operation degrades to "nothing cached" and search carries on.
 *  - Scoped to one signed-in user. Entries of anyone else are deleted on the
 *    next write and everything is wiped on sign-out.
 *  - Only server-confirmed pages are stored (optimistic rows are stripped).
 *  - Reads re-validate with Zod and drop expired, old-version or malformed
 *    entries instead of serving them.
 */

interface OfflineDb extends DBSchema {
  searchPages: {
    key: string
    value: CachedSearchEntry
    indexes: { 'by-saved': number }
  }
}

const STORE = 'searchPages'

let dbPromise: Promise<IDBPDatabase<OfflineDb>> | undefined

function getDb(): Promise<IDBPDatabase<OfflineDb>> {
  dbPromise ??= openDB<OfflineDb>(OFFLINE_DB_NAME, OFFLINE_DB_VERSION, {
    upgrade(db, oldVersion) {
      // Add a `case` per future DB_VERSION; never edit the earlier ones.
      if (oldVersion < 1) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' })
        store.createIndex('by-saved', 'savedAt')
      }
    },
    terminated() {
      dbPromise = undefined // the browser closed the connection; reopen on demand
    },
  }).catch((error: unknown) => {
    dbPromise = undefined // allow another attempt later
    throw error
  })
  return dbPromise
}

/** Runs a cache operation; any failure becomes `fallback` (and a dev-only warning). */
async function safely<T>(label: string, fallback: T, run: (db: IDBPDatabase<OfflineDb>) => Promise<T>): Promise<T> {
  try {
    return await run(await getDb())
  } catch (error) {
    if (import.meta.env.DEV) console.warn(`[offline cache] ${label} failed`, error)
    return fallback
  }
}

/** The store key: the user plus the exact request (key order is fixed by the schema). */
export function cacheEntryId(owner: string, request: SearchRequest): string {
  return JSON.stringify([owner, request])
}

export interface CachedPage {
  page: SearchResultPage
  /** Epoch milliseconds when it was saved. */
  savedAt: number
}

/** True if an entry may still be served. */
function isUsable(entry: CachedSearchEntry, owner: string, now: number): boolean {
  return (
    entry.owner === owner &&
    entry.version === CACHE_SCHEMA_VERSION &&
    now - entry.savedAt <= SEARCH_CACHE_TTL_MS &&
    now >= entry.savedAt - 60_000 // a clock set far backwards would make an entry look fresh forever
  )
}

export async function saveSearchPage(
  owner: string,
  request: SearchRequest,
  page: SearchResultPage,
  now: number = Date.now(),
): Promise<void> {
  await safely('save', undefined, async (db) => {
    const entry: CachedSearchEntry = cachedSearchEntrySchema.parse({
      id: cacheEntryId(owner, request),
      owner,
      version: CACHE_SCHEMA_VERSION,
      savedAt: now,
      request,
      // Optimistic rows are not server data; they must never be restored.
      page: { ...page, rows: page.rows.filter((row) => !row.pending) },
    })
    await db.put(STORE, entry)
    await prune(db, owner, now)
  })
}

export async function loadSearchPage(
  owner: string,
  request: SearchRequest,
  now: number = Date.now(),
): Promise<CachedPage | undefined> {
  return safely<CachedPage | undefined>('load', undefined, async (db) => {
    const id = cacheEntryId(owner, request)
    const raw: unknown = await db.get(STORE, id)
    if (raw === undefined) return undefined

    const parsed = cachedSearchEntrySchema.safeParse(raw)
    if (!parsed.success || !isUsable(parsed.data, owner, now)) {
      await db.delete(STORE, id) // expired, from another version, or malformed
      return undefined
    }
    return { page: parsed.data.page, savedAt: parsed.data.savedAt }
  })
}

/** Removes expired, foreign and over-limit entries, oldest first. */
async function prune(db: IDBPDatabase<OfflineDb>, owner: string, now: number): Promise<void> {
  const tx = db.transaction(STORE, 'readwrite')
  const keep: { id: string; savedAt: number }[] = []
  let cursor = await tx.store.index('by-saved').openCursor()
  while (cursor) {
    const parsed = cachedSearchEntrySchema.safeParse(cursor.value)
    if (parsed.success && isUsable(parsed.data, owner, now)) {
      keep.push({ id: parsed.data.id, savedAt: parsed.data.savedAt })
    } else {
      await cursor.delete()
    }
    cursor = await cursor.continue()
  }
  // `keep` is oldest-first (index order); drop the oldest beyond the limit.
  for (const stale of keep.slice(0, Math.max(0, keep.length - SEARCH_CACHE_MAX_ENTRIES))) {
    await tx.store.delete(stale.id)
  }
  await tx.done
}

/** Wipes every saved page (sign-out; the next user must never see them). */
export async function clearSearchCache(): Promise<void> {
  await safely('clear', undefined, async (db) => {
    await db.clear(STORE)
  })
}

/** Number of stored entries (diagnostics and tests). */
export async function countCachedPages(): Promise<number> {
  return safely('count', 0, (db) => db.count(STORE))
}

/** Closes the connection and forgets it; tests use this between cases. */
export async function closeSearchCache(): Promise<void> {
  const pending = dbPromise
  dbPromise = undefined
  if (pending) (await pending.catch(() => undefined))?.close()
}
