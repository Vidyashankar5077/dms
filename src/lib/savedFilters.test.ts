import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchFormValues } from '@/schemas/search'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import {
  SAVED_FILTERS_LIMIT,
  deleteSavedFilter,
  describeSavedFilter,
  loadSavedFilters,
  saveFilter,
  savedFilterToValues,
} from './savedFilters'

const hr: SearchFormValues = {
  ...EMPTY_FILTERS,
  majorHead: 'Professional',
  minorHead: 'HR',
  tags: ['invoice'],
  fromDate: new Date(2026, 0, 1),
  toDate: new Date(2026, 0, 31),
}

beforeEach(() => localStorage.clear())

describe('saved filters', () => {
  it('saves, reloads and restores the exact filters, including dates', () => {
    const result = saveFilter('9000000000', 'HR invoices', hr)
    expect(result.ok).toBe(true)

    const [saved] = loadSavedFilters('9000000000')
    expect(saved?.name).toBe('HR invoices')
    const values = savedFilterToValues(saved!)
    expect(values).toMatchObject({ majorHead: 'Professional', minorHead: 'HR', tags: ['invoice'] })
    expect(values.fromDate?.getTime()).toBe(new Date(2026, 0, 1).getTime())
    expect(values.toDate?.getTime()).toBe(new Date(2026, 0, 31).getTime())
  })

  it('keeps each user’s list separate', () => {
    saveFilter('9000000000', 'Mine', hr)
    expect(loadSavedFilters('9111111111')).toEqual([])
  })

  it('refuses an empty name and an empty filter set', () => {
    expect(saveFilter('9000000000', '   ', hr)).toEqual({ ok: false, error: 'name-required' })
    expect(saveFilter('9000000000', 'Nothing', EMPTY_FILTERS)).toEqual({ ok: false, error: 'nothing-to-save' })
  })

  it('replaces a filter saved under the same name (ignoring case) instead of duplicating it', () => {
    saveFilter('9000000000', 'HR', hr, 1)
    saveFilter('9000000000', 'hr', { ...hr, minorHead: 'Legal' }, 2)
    const list = loadSavedFilters('9000000000')
    expect(list).toHaveLength(1)
    expect(list[0]?.filters.minorHead).toBe('Legal')
  })

  it('lists the newest first and enforces the limit', () => {
    for (let i = 0; i < SAVED_FILTERS_LIMIT; i++) saveFilter('9000000000', `Filter ${i}`, hr, i + 1)
    expect(loadSavedFilters('9000000000')[0]?.name).toBe(`Filter ${SAVED_FILTERS_LIMIT - 1}`)
    expect(saveFilter('9000000000', 'One too many', hr)).toEqual({ ok: false, error: 'limit-reached' })
  })

  it('deletes one entry', () => {
    saveFilter('9000000000', 'A', hr, 1)
    saveFilter('9000000000', 'B', hr, 2)
    const [b] = loadSavedFilters('9000000000')
    const rest = deleteSavedFilter('9000000000', b!.id)
    expect(rest.map((s) => s.name)).toEqual(['A'])
    expect(loadSavedFilters('9000000000').map((s) => s.name)).toEqual(['A'])
  })

  it('drops corrupt or tampered entries instead of throwing', () => {
    const good = { id: 'ok', name: 'Good', savedAt: 5, filters: { query: '', majorHead: 'Personal', minorHead: '', tags: [], uploadedBy: '', from: '', to: '' } }
    localStorage.setItem(
      'dms.savedFilters.v1:9000000000',
      JSON.stringify([good, { id: 'bad', name: '', savedAt: 1 }, { ...good, id: 'x', filters: { ...good.filters, majorHead: 'Evil' } }, 42, null]),
    )
    expect(loadSavedFilters('9000000000').map((s) => s.id)).toEqual(['ok'])

    localStorage.setItem('dms.savedFilters.v1:9000000000', '{not json')
    expect(loadSavedFilters('9000000000')).toEqual([])
    localStorage.setItem('dms.savedFilters.v1:9000000000', '{"a":1}')
    expect(loadSavedFilters('9000000000')).toEqual([])
  })

  it('reports a storage failure instead of pretending the filter was saved', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    expect(saveFilter('9000000000', 'X', hr)).toEqual({ ok: false, error: 'storage-unavailable' })
    spy.mockRestore()
  })

  it('does nothing without a signed-in user', () => {
    expect(saveFilter(undefined, 'X', hr)).toEqual({ ok: false, error: 'storage-unavailable' })
    expect(loadSavedFilters(undefined)).toEqual([])
  })

  it('summarises a saved filter in words', () => {
    saveFilter('9000000000', 'HR invoices', { ...hr, query: 'audit' })
    expect(describeSavedFilter(loadSavedFilters('9000000000')[0]!)).toBe('Professional › HR · “audit” · #invoice · 2026-01-01 → 2026-01-31')
  })
})
