import { openDB } from 'idb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CACHE_SCHEMA_VERSION,
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  SEARCH_CACHE_MAX_ENTRIES,
  SEARCH_CACHE_TTL_MS,
} from '@/constants/offline'
import type { SearchRequest, SearchResultPage } from '@/schemas/api/search'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import {
  cacheEntryId,
  clearSearchCache,
  closeSearchCache,
  countCachedPages,
  loadSearchPage,
  saveSearchPage,
} from './searchCache'
import { buildSearchRequest } from './searchRequest'

const OWNER = '9000000000'
const request = (page = 1): SearchRequest => buildSearchRequest(EMPTY_FILTERS, page, 10)
const page = (label = 'a', extra: Partial<SearchResultPage> = {}): SearchResultPage => ({
  rows: [{ key: 'row-0', fileName: `${label}.pdf`, tags: ['RMC'], majorHead: 'Professional' }],
  total: 1,
  unmappedKeys: [],
  sampleShape: undefined,
  ...extra,
})

/** Writes a record straight into the store, bypassing the module (to plant bad data). */
async function plant(record: unknown) {
  await countCachedPages() // opens the database through the module, which creates the store
  await closeSearchCache()
  const db = await openDB(OFFLINE_DB_NAME, OFFLINE_DB_VERSION)
  await db.put('searchPages', record)
  db.close()
}

beforeEach(() => {
  vi.restoreAllMocks()
})

describe('searchCache', () => {
  it('round-trips a page, validated and with its save time', async () => {
    await saveSearchPage(OWNER, request(), page('a'), 1_000)
    const loaded = await loadSearchPage(OWNER, request(), 2_000)
    expect(loaded).toEqual({ page: page('a'), savedAt: 1_000 })
  })

  it('returns nothing for a request that was never saved', async () => {
    await saveSearchPage(OWNER, request(1), page('a'))
    expect(await loadSearchPage(OWNER, request(2))).toBeUndefined()
  })

  it('keys by the exact request (page, filters)', async () => {
    await saveSearchPage(OWNER, request(1), page('first'))
    await saveSearchPage(OWNER, request(2), page('second'))
    expect((await loadSearchPage(OWNER, request(1)))?.page.rows[0]?.fileName).toBe('first.pdf')
    expect((await loadSearchPage(OWNER, request(2)))?.page.rows[0]?.fileName).toBe('second.pdf')
  })

  it('never serves one user the results saved for another, and removes them on the next write', async () => {
    await saveSearchPage('1111111111', request(), page('theirs'))
    expect(await loadSearchPage(OWNER, request())).toBeUndefined()

    await saveSearchPage(OWNER, request(), page('mine'))
    expect(await countCachedPages()).toBe(1) // the other user's entry was pruned
    expect(await loadSearchPage('1111111111', request())).toBeUndefined()
  })

  it('expires entries after the TTL and deletes them', async () => {
    await saveSearchPage(OWNER, request(), page(), 0)
    expect(await loadSearchPage(OWNER, request(), SEARCH_CACHE_TTL_MS)).toBeDefined() // exactly at the limit
    expect(await loadSearchPage(OWNER, request(), SEARCH_CACHE_TTL_MS + 1)).toBeUndefined()
    expect(await countCachedPages()).toBe(0)
  })

  it('discards entries written by another schema version', async () => {
    await plant({
      id: cacheEntryId(OWNER, request()),
      owner: OWNER,
      version: CACHE_SCHEMA_VERSION + 1,
      savedAt: Date.now(),
      request: request(),
      page: page(),
    })
    expect(await loadSearchPage(OWNER, request())).toBeUndefined()
    expect(await countCachedPages()).toBe(0)
  })

  it('discards malformed entries instead of crashing or serving them', async () => {
    await plant({
      id: cacheEntryId(OWNER, request()),
      owner: OWNER,
      version: CACHE_SCHEMA_VERSION,
      savedAt: Date.now(),
      request: request(),
      page: { rows: [{ key: 123, tags: 'not-an-array' }], unmappedKeys: [] },
    })
    expect(await loadSearchPage(OWNER, request())).toBeUndefined()
    expect(await countCachedPages()).toBe(0)
  })

  it('does not trust an entry dated in the future (clock moved back)', async () => {
    await saveSearchPage(OWNER, request(), page(), 10 * 60_000)
    expect(await loadSearchPage(OWNER, request(), 0)).toBeUndefined()
  })

  it('keeps only the most recent entries', async () => {
    const total = SEARCH_CACHE_MAX_ENTRIES + 5
    for (let i = 1; i <= total; i += 1) await saveSearchPage(OWNER, request(i), page(String(i)), 1_000 + i)
    expect(await countCachedPages()).toBe(SEARCH_CACHE_MAX_ENTRIES)
    expect(await loadSearchPage(OWNER, request(1), 2_000)).toBeUndefined() // oldest dropped
    expect(await loadSearchPage(OWNER, request(total), 2_000)).toBeDefined() // newest kept
  })

  it('never stores optimistic rows', async () => {
    const withPending = page('a', {
      rows: [
        { key: 'pending-1', fileName: 'new.pdf', tags: [], pending: true },
        { key: 'row-0', fileName: 'a.pdf', tags: [] },
      ],
    })
    await saveSearchPage(OWNER, request(), withPending)
    const loaded = await loadSearchPage(OWNER, request())
    expect(loaded?.page.rows.map((r) => r.key)).toEqual(['row-0'])
  })

  it('clearSearchCache removes everything (sign-out)', async () => {
    await saveSearchPage(OWNER, request(1), page())
    await saveSearchPage(OWNER, request(2), page())
    await clearSearchCache()
    expect(await countCachedPages()).toBe(0)
  })

  it('degrades to "nothing cached" instead of throwing when IndexedDB is unavailable', async () => {
    await closeSearchCache()
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(saveSearchPage(OWNER, request(), page())).resolves.toBeUndefined()
    await expect(loadSearchPage(OWNER, request())).resolves.toBeUndefined()
    await expect(clearSearchCache()).resolves.toBeUndefined()
    await expect(countCachedPages()).resolves.toBe(0)
  })

  it('recovers once IndexedDB works again', async () => {
    await closeSearchCache()
    const spy = vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await saveSearchPage(OWNER, request(), page('lost'))
    expect(spy).toHaveBeenCalled()

    await saveSearchPage(OWNER, request(), page('kept'))
    expect((await loadSearchPage(OWNER, request()))?.page.rows[0]?.fileName).toBe('kept.pdf')
  })
})
