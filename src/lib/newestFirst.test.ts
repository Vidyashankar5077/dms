import { describe, expect, it } from 'vitest'
import type { DocumentRecord } from '@/schemas/api/search'
import { sortNewestFirst } from './newestFirst'

const row = (key: string, extra: Partial<DocumentRecord> = {}): DocumentRecord => ({ key, tags: [], ...extra })
const keys = (rows: DocumentRecord[]) => rows.map((r) => r.key)

describe('sortNewestFirst', () => {
  it('reverses an oldest-first window when rows carry no upload data', () => {
    expect(keys(sortNewestFirst([row('a'), row('b'), row('c')]))).toEqual(['c', 'b', 'a'])
  })

  it('orders by upload time, newest first, whatever order the rows came in', () => {
    const rows = [
      row('mid', { uploadedAt: '2026-12-10T09:00:00' }),
      row('new', { uploadedAt: '2026-12-16T18:30:00' }),
      row('old', { uploadedAt: '2026-12-01T08:00:00' }),
    ]
    expect(keys(sortNewestFirst(rows))).toEqual(['new', 'mid', 'old'])
  })

  it('breaks a tie in upload time with the numeric document id (10 is newer than 9)', () => {
    const rows = [
      row('nine', { id: '9', uploadedAt: '2026-12-16T10:00:00' }),
      row('ten', { id: '10', uploadedAt: '2026-12-16T10:00:00' }),
    ]
    expect(keys(sortNewestFirst(rows))).toEqual(['ten', 'nine'])
  })

  it('orders by numeric id alone when there is no usable upload time', () => {
    const rows = [row('a', { id: '9' }), row('b', { id: '100' }), row('c', { id: '25' })]
    expect(keys(sortNewestFirst(rows))).toEqual(['b', 'c', 'a'])
  })

  it('uses no key that is missing on some rows: it falls back to the reversed order', () => {
    const rows = [
      row('a', { uploadedAt: '2026-12-16T10:00:00' }),
      row('b'), // no upload time: ordering by time would be inconsistent
      row('c', { uploadedAt: '2026-12-01T10:00:00' }),
    ]
    expect(keys(sortNewestFirst(rows))).toEqual(['c', 'b', 'a'])
  })

  it('ignores an unparseable upload time', () => {
    const rows = [row('a', { uploadedAt: 'not a date' }), row('b', { uploadedAt: 'later' })]
    expect(keys(sortNewestFirst(rows))).toEqual(['b', 'a'])
  })

  it('does not modify its input and handles an empty list', () => {
    const rows = [row('a'), row('b')]
    sortNewestFirst(rows)
    expect(keys(rows)).toEqual(['a', 'b'])
    expect(sortNewestFirst([])).toEqual([])
  })
})
