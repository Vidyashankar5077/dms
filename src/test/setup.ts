import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { setRequestRateLimit } from '@/services/apiClient'
import { closeSearchCache } from '@/services/searchCache'

// Requests in tests are mocked, so they are not paced; `requestLimiter.test.ts` covers the pacing.
setRequestRateLimit(Number.POSITIVE_INFINITY)

// jsdom has no IndexedDB. fake-indexeddb is a complete in-memory implementation,
// so the real `idb` code paths run in tests. Every test starts with an empty
// database, so saved search pages never leak from one test into the next.
//
// `beforeEach` comes from the globals (`test.globals: true`).
const { beforeEach } = globalThis as unknown as Pick<typeof import('vitest'), 'beforeEach'>

beforeEach(async () => {
  await closeSearchCache()
  globalThis.indexedDB = new IDBFactory()
})
