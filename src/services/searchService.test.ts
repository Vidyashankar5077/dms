import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'
import { PAGE_FETCH_CONCURRENCY } from '@/constants/search'
import type { SearchApiRequest } from '@/schemas/api/search'
import { apiClient } from './apiClient'
import { buildSearchRequest } from './searchRequest'
import { searchDocuments } from './searchService'
import { EMPTY_FILTERS } from '@/utils/searchParams'

const original = apiClient.defaults.adapter
afterEach(() => {
  apiClient.defaults.adapter = original
})

const rowsFor = (start: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    major_head: 'Professional',
    document_remarks: `Doc ${start + i + 1}`,
    tags: [],
  }))

/** A server holding `serverTotal` documents that answers any start/length. */
function server(serverTotal: number | undefined, options: { failAtStart?: number; delayMs?: number } = {}) {
  const requests: SearchApiRequest[] = []
  let inFlight = 0
  let maxInFlight = 0
  const aborted: number[] = []
  const adapter: AxiosAdapter = (config: InternalAxiosRequestConfig) =>
    new Promise((resolve, reject) => {
      const request = JSON.parse(String(config.data)) as SearchApiRequest
      requests.push(request)
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      config.signal?.addEventListener?.('abort', () => {
        aborted.push(request.start)
        inFlight -= 1
        reject(Object.assign(new Error('canceled'), { __CANCEL__: true, code: 'ERR_CANCELED', isAxiosError: true }))
      })
      setTimeout(() => {
        if (config.signal?.aborted) return
        inFlight -= 1
        if (request.start === options.failAtStart) {
          reject(Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', config }))
          return
        }
        const available = serverTotal === undefined ? 10_000 : Math.max(0, serverTotal - request.start)
        const count = Math.min(request.length, available)
        resolve({
          data: { data: rowsFor(request.start, count), ...(serverTotal === undefined ? {} : { recordsFiltered: serverTotal }) },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        })
      }, options.delayMs ?? 1)
    })
  apiClient.defaults.adapter = adapter
  return { requests, maxInFlight: () => maxInFlight, aborted }
}

const pageRequest = (page: number, size: number) => buildSearchRequest(EMPTY_FILTERS, page, size)

describe('searchDocuments (newest upload first)', () => {
  it('learns the total with a one-row probe, then reads the page from the END of the results', async () => {
    const s = server(500)
    const page = await searchDocuments(pageRequest(1, 100))
    expect(s.requests.map((r) => [r.start, r.length])).toEqual([
      [0, 1], // the probe
      [400, 100], // the newest 100 of 500, counted from the oldest
    ])
    expect(page.rows).toHaveLength(100)
    expect(page.total).toBe(500)
    // The server lists oldest-first, so the page is reversed: the newest document is the first row.
    expect(page.rows[0]?.remarks).toBe('Doc 500')
    expect(page.rows[99]?.remarks).toBe('Doc 401')
  })

  it('the next page continues backwards in time, and the last page holds the oldest documents', async () => {
    server(250)
    const second = await searchDocuments(pageRequest(2, 100))
    expect(second.rows.map((r) => r.remarks)[0]).toBe('Doc 150')
    expect(second.rows).toHaveLength(100)
    const last = await searchDocuments(pageRequest(3, 100))
    expect(last.rows).toHaveLength(50)
    expect(last.rows[0]?.remarks).toBe('Doc 50')
    expect(last.rows[49]?.remarks).toBe('Doc 1')
  })

  it('does not probe again when the caller already knows the total', async () => {
    const s = server(500)
    await searchDocuments(pageRequest(1, 100), undefined, { total: 500 })
    expect(s.requests.map((r) => [r.start, r.length])).toEqual([[400, 100]])
  })

  it('orders a window by upload time, even when the server sent it out of order', async () => {
    apiClient.defaults.adapter = async (config) => {
      const request = JSON.parse(String(config.data)) as SearchApiRequest
      const rows = [
        { document_id: 2, upload_time: '2026-12-10T09:00:00', document_remarks: 'middle' },
        { document_id: 3, upload_time: '2026-12-16T18:30:00', document_remarks: 'newest' },
        { document_id: 1, upload_time: '2026-12-01T08:00:00', document_remarks: 'oldest' },
      ].slice(request.start, request.start + request.length)
      return { data: { data: rows, recordsFiltered: 3 }, status: 200, statusText: '', headers: {}, config }
    }
    const page = await searchDocuments(pageRequest(1, 10))
    expect(page.rows.map((r) => r.remarks)).toEqual(['newest', 'middle', 'oldest'])
  })

  it('answers a page past the end with no rows but the total, without a second request', async () => {
    const s = server(50)
    const page = await searchDocuments(pageRequest(9, 100))
    expect(page.rows).toEqual([])
    expect(page.total).toBe(50)
    expect(s.requests).toHaveLength(1) // only the probe
  })

  it('assembles a 1,000-row page from ten requests of at most 100, in order, without duplicates', async () => {
    const s = server(2500)
    const page = await searchDocuments(pageRequest(2, 1000))

    // The probe, then page 2 = documents 501–1500 counted from the oldest, in ten requests.
    const chunks = s.requests.filter((r) => r.length > 1)
    expect(s.requests).toHaveLength(11)
    expect(chunks).toHaveLength(10)
    expect(Math.max(...chunks.map((r) => r.length))).toBe(100)
    expect(chunks.map((r) => r.start).sort((a, b) => a - b)).toEqual([500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400])
    expect(page.rows).toHaveLength(1000)
    expect(page.total).toBe(2500)
    expect(new Set(page.rows.map((r) => r.key)).size).toBe(1000)
    // Newest first: Doc 1500 down to Doc 501, no gaps and no duplicates.
    expect(page.rows.map((r) => r.remarks)).toEqual(Array.from({ length: 1000 }, (_, i) => `Doc ${1500 - i}`))
  })

  it('never runs more requests at once than the concurrency limit', async () => {
    const s = server(5000, { delayMs: 15 })
    await searchDocuments(pageRequest(1, 1000))
    expect(s.maxInFlight()).toBeLessThanOrEqual(PAGE_FETCH_CONCURRENCY)
    expect(s.maxInFlight()).toBeGreaterThan(1) // and does use the parallelism
  })

  it('does not ask for rows beyond the reported total', async () => {
    const s = server(230)
    const page = await searchDocuments(pageRequest(1, 1000))
    expect(page.rows).toHaveLength(230)
    // The probe (start 0, one row), then the three requests that cover all 230 rows.
    expect(s.requests.map((r) => r.start).sort((a, b) => a - b)).toEqual([0, 0, 100, 200])
    expect(s.requests.filter((r) => r.length > 1).map((r) => r.length).sort((a, b) => a - b)).toEqual([30, 100, 100])
  })

  it('stops at a short page when the server reports no total', async () => {
    const starts: number[] = []
    // A bare array: no total anywhere. The server holds 130 rows.
    apiClient.defaults.adapter = async (config) => {
      const request = JSON.parse(String(config.data)) as SearchApiRequest
      starts.push(request.start)
      const count = Math.min(request.length, Math.max(0, 130 - request.start))
      return { data: rowsFor(request.start, count), status: 200, statusText: '', headers: {}, config }
    }
    const page = await searchDocuments(pageRequest(1, 500))
    expect(page.rows).toHaveLength(130)
    expect(page.total).toBeUndefined()
    // Without a total the end cannot be located, so the server's own order is used (probe first, then the
    // page from its start): the first request is alone, the next batch holds the rest, and nothing further
    // is sent after the short page.
    expect(starts[0]).toBe(0)
    expect(starts.slice(1).sort((x, y) => x - y)).toEqual([0, 100, 200, 300, 400])
    expect(page.rows[0]?.remarks).toBe('Doc 1') // server order, not reversed
  })

  it('fails the whole page, and cancels the sibling requests, if one request fails', async () => {
    // Page 1 of 5,000 is rows 4000–4999: after the head request come batches of four; 4200 fails.
    const s = server(5000, { failAtStart: 4200, delayMs: 20 })
    await expect(searchDocuments(pageRequest(1, 1000))).rejects.toMatchObject({ kind: 'network' })
    expect(s.aborted.length).toBeGreaterThan(0)
    // Requests after the failed batch were never sent.
    expect(Math.max(...s.requests.map((r) => r.start))).toBeLessThan(4500)
  })

  it('propagates an abort from the caller to every request', async () => {
    const s = server(5000, { delayMs: 50 })
    const controller = new AbortController()
    const promise = searchDocuments(pageRequest(1, 1000), controller.signal)
    setTimeout(() => controller.abort(), 10)
    await expect(promise).rejects.toBeDefined()
    expect(s.requests.length).toBeGreaterThan(0)
  })
})
