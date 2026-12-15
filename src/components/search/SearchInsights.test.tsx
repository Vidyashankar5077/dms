import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DocumentRecord } from '@/schemas/api/search'
import { SearchInsights } from './SearchInsights'

const rows: DocumentRecord[] = [
  { key: 'a', majorHead: 'Professional', tags: ['finance', 'batch1'], documentDate: '02-02-2026' },
  { key: 'b', majorHead: 'Personal', tags: ['family'], documentDate: '11-02-2026' },
]

const value = (label: string) => screen.getByText(label).parentElement?.querySelector('dd')?.textContent

describe('SearchInsights', () => {
  it('shows the four figures counted from the rows', () => {
    render(<SearchInsights rows={rows} total={2} mayHaveMore={false} loading={false} failed={false} />)
    expect(value('Documents')).toBe('2')
    expect(value('Categories')).toBe('2')
    expect(value('Unique Tags')).toBe('3')
    expect(value('Latest Document')).toBe('11 Feb 2026')
    expect(screen.getByTestId('insights-note').textContent).toMatch(/Counted from all 2 matching documents/)
  })

  it('says the other figures cover only this page when there are more matches', () => {
    render(<SearchInsights rows={rows} total={1500} mayHaveMore loading={false} failed={false} />)
    expect(value('Documents')).toBe('1,500')
    expect(screen.getByTestId('insights-note').textContent).toMatch(/2 documents on this page, not all 1,500 matches/)
  })

  it('shows placeholders, not numbers, while loading', () => {
    render(<SearchInsights rows={[]} total={undefined} mayHaveMore={false} loading failed={false} />)
    expect(screen.getByTestId('insights-note').textContent).toMatch(/Calculating/)
    expect(screen.queryByText('0')).toBeNull()
  })

  it('shows dashes and an honest note when there is nothing to summarise', () => {
    render(<SearchInsights rows={[]} total={0} mayHaveMore={false} loading={false} failed={false} />)
    const region = screen.getByRole('region', { name: 'AI Insights' })
    expect(within(region).getAllByText('—')).toHaveLength(4)
    expect(screen.getByTestId('insights-note').textContent).toMatch(/No results to summarise/)
  })

  it('shows "—" for the latest date when no row has a readable one', () => {
    render(<SearchInsights rows={[{ key: 'a', tags: [], documentDate: 'March-ish' }]} total={1} mayHaveMore={false} loading={false} failed={false} />)
    expect(value('Latest Document')).toBe('—')
  })
})
