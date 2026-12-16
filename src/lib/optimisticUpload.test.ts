import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import type { SearchQueryData } from '@/hooks/useDocumentSearch'
import type { DocumentRecord, SearchRequest } from '@/schemas/api/search'
import type { UploadFormValues } from '@/schemas/upload'
import { buildSearchRequest } from '@/services/searchRequest'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import { queryKeys } from './queryKeys'
import {
  applyOptimisticUpload,
  pendingRowFor,
  requestWouldInclude,
  rollbackOptimisticUpload,
  withPendingRow,
  withoutPendingRow,
} from './optimisticUpload'

const values: UploadFormValues = {
  documentDate: new Date(2024, 1, 12), // 12-02-2024
  majorHead: 'Professional',
  minorHead: 'Accounts',
  tags: ['RMC', 'Q1'],
  remarks: ' Quarterly ',
  file: new File(['%PDF-1.7'], 'inv.pdf'),
}
const row = pendingRowFor(values, 'u1')
const request = (patch: Partial<SearchRequest> = {}): SearchRequest => ({
  ...buildSearchRequest(EMPTY_FILTERS, 1, 10),
  ...patch,
})
const page = (rows: DocumentRecord[], total: number | null = rows.length): SearchQueryData => ({
  rows,
  total: total ?? undefined,
  unmappedKeys: [],
  sampleShape: undefined,
  source: 'network',
})

describe('pendingRowFor', () => {
  it('describes the upload and is marked pending', () => {
    expect(row).toEqual({
      key: 'pending-u1',
      fileName: 'inv.pdf',
      majorHead: 'Professional',
      minorHead: 'Accounts',
      documentDate: '12-02-2024',
      remarks: 'Quarterly',
      tags: ['RMC', 'Q1'],
      pending: true,
    })
  })
})

describe('requestWouldInclude', () => {
  it('accepts an unfiltered first page', () => {
    expect(requestWouldInclude(request(), row)).toBe(true)
  })

  it('rejects later pages, free-text queries and uploader filters (cannot be evaluated)', () => {
    expect(requestWouldInclude(request({ start: 10 }), row)).toBe(false)
    expect(requestWouldInclude(request({ search: { value: 'invoice' } }), row)).toBe(false)
    expect(requestWouldInclude(request({ uploaded_by: 'x' }), row)).toBe(false)
  })

  it('matches category filters exactly', () => {
    expect(requestWouldInclude(request({ major_head: 'Professional' }), row)).toBe(true)
    expect(requestWouldInclude(request({ major_head: 'Personal' }), row)).toBe(false)
    expect(requestWouldInclude(request({ major_head: 'Professional', minor_head: 'Accounts' }), row)).toBe(true)
    expect(requestWouldInclude(request({ major_head: 'Professional', minor_head: 'HR' }), row)).toBe(false)
  })

  it('requires every searched tag to be on the document (case-insensitive)', () => {
    expect(requestWouldInclude(request({ tags: [{ tag_name: 'rmc' }] }), row)).toBe(true)
    expect(requestWouldInclude(request({ tags: [{ tag_name: 'RMC' }, { tag_name: 'Q1' }] }), row)).toBe(true)
    expect(requestWouldInclude(request({ tags: [{ tag_name: 'RMC' }, { tag_name: 'Q9' }] }), row)).toBe(false)
  })

  it('respects the date range, inclusively', () => {
    // Filters are YYYY-MM-DD (search format); the pending row's date is DD-MM-YYYY (upload format).
    expect(requestWouldInclude(request({ from_date: '2024-02-12', to_date: '2024-02-12' }), row)).toBe(true)
    expect(requestWouldInclude(request({ from_date: '2024-02-13' }), row)).toBe(false)
    expect(requestWouldInclude(request({ to_date: '2024-02-11' }), row)).toBe(false)
    expect(requestWouldInclude(request({ from_date: '2024-01-01', to_date: '2024-12-31' }), row)).toBe(true)
  })
})

describe('withPendingRow / withoutPendingRow', () => {
  const old: DocumentRecord = { key: 'row-0', tags: [] }

  it('adds the row first, bumps the total, and keeps the page at its requested length', () => {
    const full = page(Array.from({ length: 10 }, (_, i) => ({ key: `row-${i}`, tags: [] })), 40)
    const next = withPendingRow(full, request(), row)
    expect(next?.rows).toHaveLength(10)
    expect(next?.rows[0]).toBe(row)
    expect(next?.rows.at(-1)?.key).toBe('row-8')
    expect(next?.total).toBe(41)
  })

  it('keeps an unknown total unknown', () => {
    expect(withPendingRow(page([old], null), request(), row)?.total).toBeUndefined()
  })

  it('leaves saved (offline) copies, other pages and already-added rows alone', () => {
    expect(withPendingRow({ ...page([old]), source: 'cache', cachedAt: 1 }, request(), row)).toBeNull()
    expect(withPendingRow(page([old]), request({ start: 10 }), row)).toBeNull()
    expect(withPendingRow(page([row]), request(), row)).toBeNull()
  })

  it('withoutPendingRow takes exactly that row and one off the total', () => {
    const next = withoutPendingRow(page([row, old], 2), 'pending-u1') as SearchQueryData
    expect(next.rows).toEqual([old])
    expect(next.total).toBe(1)
    const untouched = page([old])
    expect(withoutPendingRow(untouched, 'pending-u1')).toBe(untouched)
  })
})

describe('applyOptimisticUpload / rollbackOptimisticUpload', () => {
  it('writes the optimistic data and restores the previous data', async () => {
    const client = new QueryClient()
    const searchKey = queryKeys.documents.search(request())
    const otherPageKey = queryKeys.documents.search(request({ start: 10 }))
    const tagKey = queryKeys.tags.search('rm')
    const before = page([{ key: 'row-0', tags: [] }])
    const otherPage = page([{ key: 'row-10', tags: [] }])
    const tags = ['RMC']
    client.setQueryData(searchKey, before)
    client.setQueryData(otherPageKey, otherPage)
    client.setQueryData(tagKey, tags)

    const snapshot = await applyOptimisticUpload(client, { ...values, tags: ['RMC', 'RMX'] }, 'u1')
    expect((client.getQueryData(searchKey) as SearchQueryData).rows[0]?.pending).toBe(true)
    expect(client.getQueryData(otherPageKey)).toBe(otherPage)
    expect(client.getQueryData(tagKey)).toEqual(['RMX', 'RMC'])

    rollbackOptimisticUpload(client, snapshot)
    expect(client.getQueryData(searchKey)).toEqual(before)
    expect(client.getQueryData(tagKey)).toEqual(tags)
    expect((client.getQueryData(searchKey) as SearchQueryData).rows.some((r) => r.pending)).toBe(false)
  })

  it('does nothing harmful when there is no cached data, or it was removed meanwhile', async () => {
    const client = new QueryClient()
    const snapshot = await applyOptimisticUpload(client, values, 'u1')
    expect(snapshot.entries).toEqual([])

    client.setQueryData(queryKeys.documents.search(request()), page([]))
    const second = await applyOptimisticUpload(client, values, 'u2')
    client.clear()
    rollbackOptimisticUpload(client, second)
    expect(client.getQueryCache().getAll()).toHaveLength(0) // not resurrected
  })
})
