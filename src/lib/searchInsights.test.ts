import { describe, expect, it } from 'vitest'
import type { DocumentRecord } from '@/schemas/api/search'
import { computeInsights } from './searchInsights'

const row = (key: string, extra: Partial<DocumentRecord> = {}): DocumentRecord => ({ key, tags: [], ...extra })

describe('computeInsights', () => {
  it('counts categories, unique tags and the latest document date from the rows themselves', () => {
    const insights = computeInsights(
      [
        row('a', { majorHead: 'Professional', tags: ['finance', 'Batch1'], documentDate: '02-02-2026' }),
        row('b', { majorHead: 'Personal', tags: ['Finance', 'family'], documentDate: '11-02-2026' }),
        row('c', { majorHead: 'Professional', tags: ['family'], documentDate: '2026-01-05' }),
      ],
      3,
      false,
    )
    expect(insights.documents).toBe(3)
    expect(insights.categories).toEqual(['Personal', 'Professional'])
    // case-insensitive: "finance" and "Finance" are one tag
    expect(insights.tags).toEqual(['Batch1', 'family', 'finance'])
    expect(insights.latestDocumentDate?.getFullYear()).toBe(2026)
    expect(insights.latestDocumentDate?.getMonth()).toBe(1)
    expect(insights.latestDocumentDate?.getDate()).toBe(11)
    expect(insights.scope).toBe('all')
  })

  it('reports the server total but flags that the other figures cover the loaded page only', () => {
    const insights = computeInsights([row('a', { majorHead: 'Personal', tags: ['x'] })], 1500, true)
    expect(insights.documents).toBe(1500)
    expect(insights.sampleSize).toBe(1)
    expect(insights.scope).toBe('page')
  })

  it('falls back to the number of loaded rows when the server reports no total', () => {
    expect(computeInsights([row('a'), row('b')], undefined, false).documents).toBe(2)
  })

  it('never invents a value: no readable date means no latest date', () => {
    const insights = computeInsights([row('a', { documentDate: 'sometime in March' }), row('b')], undefined, false)
    expect(insights.latestDocumentDate).toBeUndefined()
    expect(insights.categories).toEqual([])
    expect(insights.tags).toEqual([])
  })

  it('ignores optimistic rows the server has not confirmed', () => {
    const insights = computeInsights(
      [row('a', { majorHead: 'Personal', tags: ['x'] }), row('p', { majorHead: 'Professional', tags: ['y'], pending: true })],
      undefined,
      false,
    )
    expect(insights.documents).toBe(1)
    expect(insights.categories).toEqual(['Personal'])
    expect(insights.tags).toEqual(['x'])
  })
})
