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

describe('searchDocuments', () => {
  it('sends one request for a page within the API maximum', async () => {
    const s = server(500)
    const page = await searchDocuments(pageRequest(1, 100))
    expect(s.requests).toHaveLength(1)
    expect(page.rows).toHaveLength(100)
  })

  it('assembles a 1,000-row page from ten requests of at most 100, in order, without duplicates', async () => {
    const s = server(2500)
    const page = await searchDocuments(pageRequest(2, 1000))

    expect(s.requests).toHaveLength(10)
    expect(Math.max(...s.requests.map((r) => r.length))).toBe(100)
    expect(page.rows).toHaveLength(1000)
    expect(page.total).toBe(2500)
    expect(page.rows[0]?.key).toBe('row-1000')
    expect(page.rows[999]?.key).toBe('row-1999')
    expect(new Set(page.rows.map((r) => r.key)).size).toBe(1000)
    expect(page.rows.map((r) => r.remarks)).toEqual(Array.from({ length: 1000 }, (_, i) => `Doc ${1001 + i}`))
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
    expect(s.requests.map((r) => r.start).sort((a, b) => a - b)).toEqual([0, 100, 200])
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
    // First request is alone; the next batch holds the rest, and nothing further is sent after the short page.
    expect(starts.sort((x, y) => x - y)).toEqual([0, 100, 200, 300, 400])
  })

  it('returns an empty page when the page is beyond the data', async () => {
    server(50)
    const page = await searchDocuments(pageRequest(9, 100))
    expect(page.rows).toEqual([])
  })

  it('fails the whole page, and cancels the sibling requests, if one request fails', async () => {
    const s = server(5000, { failAtStart: 200, delayMs: 20 })
    await expect(searchDocuments(pageRequest(1, 1000))).rejects.toMatchObject({ kind: 'network' })
    expect(s.aborted.length).toBeGreaterThan(0)
    // Requests after the failed batch were never sent.
    expect(Math.max(...s.requests.map((r) => r.start))).toBeLessThan(500)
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
