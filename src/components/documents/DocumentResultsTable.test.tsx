import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { DocumentResultsTable, ROW_HEIGHT_PX } from './DocumentResultsTable'

const VIEWPORT_PX = 600

/**
 * jsdom has no layout, so every element is 0×0 and a virtualiser would see an
 * empty viewport. The virtualiser reads `clientHeight`/`clientWidth`; give
 * elements a viewport-sized box for the duration of each test.
 */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEWPORT_PX)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
})
afterEach(() => vi.restoreAllMocks())

const makeRows = (count: number): DocumentRecord[] =>
  Array.from({ length: count }, (_, i) => ({
    key: `row-${i}`,
    fileName: `Doc ${i + 1}.pdf`,
    majorHead: 'Professional',
    minorHead: 'Accounts',
    documentDate: '12-02-2024',
    tags: ['RMC'],
  }))

function renderTable(rows: DocumentRecord[], props: Partial<Parameters<typeof DocumentResultsTable>[0]> = {}) {
  const handlers = {
    onToggleRow: vi.fn(),
    onToggleAll: vi.fn(),
    onPreview: vi.fn(),
    onDownload: vi.fn(),
  }
  const utils = render(
    <DocumentResultsTable
      rows={rows}
      firstRowNumber={1}
      selectedKeys={new Set()}
      accessibleKeys={new Set()}
      busyKeys={new Set()}
      {...handlers}
      {...props}
    />,
  )
  return { ...utils, ...handlers }
}

const mountedRows = () => screen.getAllByRole('row').length - 1 // minus the header row
const scrollTo = (offset: number) => {
  const region = screen.getByRole('region')
  region.scrollTop = offset
  fireEvent.scroll(region)
}

describe('DocumentResultsTable: virtualisation (1,000+ rows)', () => {
  it('mounts only a window of 1,200 rows, not all of them', () => {
    const { container } = renderTable(makeRows(1200))

    const mounted = mountedRows()
    expect(mounted).toBeGreaterThan(0)
    // viewport / row height + overscan on both sides, with some slack
    expect(mounted).toBeLessThanOrEqual(Math.ceil(VIEWPORT_PX / ROW_HEIGHT_PX) + 2 * 8 + 2)
    expect(container.querySelectorAll('[role="row"]').length).toBeLessThan(40)
    expect(container.querySelectorAll('*').length).toBeLessThan(1500) // the whole DOM, not just rows
  })

  it('keeps the DOM bounded however many rows there are', () => {
    const small = renderTable(makeRows(1200))
    const smallNodes = small.container.querySelectorAll('*').length
    small.unmount()
    const big = renderTable(makeRows(20_000))
    expect(big.container.querySelectorAll('*').length).toBeLessThan(smallNodes + 50)
  })

  it('gives the scroll area the full height of all rows, so the scrollbar is honest', () => {
    renderTable(makeRows(1200))
    const body = screen.getAllByRole('rowgroup')[1] as HTMLElement
    expect(body.style.height).toBe(`${1200 * ROW_HEIGHT_PX}px`)
  })

  it('exposes the full table to assistive technology even though most rows are not in the DOM', () => {
    renderTable(makeRows(1200))
    const table = screen.getByRole('table', { name: 'Search results' })
    expect(table.getAttribute('aria-rowcount')).toBe('1201') // 1,200 rows + header
    const rows = screen.getAllByRole('row')
    expect(rows[0]?.getAttribute('aria-rowindex')).toBe('1') // header
    expect(rows[1]?.getAttribute('aria-rowindex')).toBe('2')
    expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(3)
  })

  it('makes the scroll area a labelled, keyboard-focusable region', () => {
    renderTable(makeRows(1200))
    const region = screen.getByRole('region', { name: /1,200 rows, scrollable/ })
    expect(region.tabIndex).toBe(0)
  })

  it('renders the rows that scroll into view and unmounts the ones that left', () => {
    renderTable(makeRows(1200))
    expect(screen.getByText('Doc 1.pdf')).toBeTruthy()
    expect(screen.queryByText('Doc 601.pdf')).toBeNull()

    scrollTo(600 * ROW_HEIGHT_PX)

    expect(screen.getByText('Doc 601.pdf')).toBeTruthy()
    expect(screen.queryByText('Doc 1.pdf')).toBeNull()
    expect(mountedRows()).toBeLessThan(40)
    const row601 = screen.getByText('Doc 601.pdf').closest('[role="row"]')
    expect(row601?.getAttribute('aria-rowindex')).toBe('602')
  })

  it('can reach the very last row', () => {
    renderTable(makeRows(1200))
    scrollTo(1200 * ROW_HEIGHT_PX)
    expect(screen.getByText('Doc 1200.pdf')).toBeTruthy()
  })

  it('selecting every row works on rows that are not mounted', async () => {
    const user = userEvent.setup()
    const { onToggleAll } = renderTable(makeRows(1200))
    await user.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }))
    expect(onToggleAll).toHaveBeenCalledWith(true)
  })

  it('shows the header checkbox as fully selected when all 1,200 keys are selected', () => {
    const rows = makeRows(1200)
    renderTable(rows, { selectedKeys: new Set(rows.map((r) => r.key)) })
    const all = screen.getByRole('checkbox', { name: 'Select all rows on this page' }) as HTMLInputElement
    expect(all.checked).toBe(true)
    expect(all.indeterminate).toBe(false)
  })

  it('wires row actions on windowed rows', async () => {
    const user = userEvent.setup()
    const rows = makeRows(1200)
    const { onToggleRow, onPreview } = renderTable(rows, { accessibleKeys: new Set(rows.map((r) => r.key)) })
    await user.click(screen.getByRole('checkbox', { name: 'Select row 3' }))
    expect(onToggleRow).toHaveBeenCalledWith('row-2', true)
    await user.click(screen.getByRole('button', { name: 'Preview Doc 3.pdf' }))
    expect(onPreview).toHaveBeenCalledWith('row-2')
  })

  it('labels rows with their number on the whole result, not the window', () => {
    renderTable(makeRows(1200), { firstRowNumber: 1001 })
    expect(screen.getByRole('checkbox', { name: 'Select row 1001' })).toBeTruthy()
  })
})

describe('DocumentResultsTable: small pages', () => {
  it('renders every row normally, with no scroll area, up to the threshold', () => {
    renderTable(makeRows(50))
    expect(mountedRows()).toBe(50)
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('switches to windowing just above the threshold', () => {
    renderTable(makeRows(51))
    expect(screen.getByRole('region')).toBeTruthy()
    expect(mountedRows()).toBeLessThan(51)
  })

  it('can be told to virtualise earlier (used to test the boundary)', () => {
    renderTable(makeRows(20), { virtualizeAbove: 10 })
    expect(screen.getByRole('region')).toBeTruthy()
  })
})

describe('DocumentResultsTable: row presentation', () => {
  it('shows the file type only when an extension says so, and never guesses otherwise', () => {
    renderTable([
      { key: 'a', fileName: 'Invoice_1.pdf', tags: [] },
      { key: 'b', fileName: 'scan.png', tags: [] },
      { key: 'c', remarks: 'No file name at all', tags: [] },
    ])
    const rows = screen.getAllByRole('row').slice(1)
    expect(within(rows[0]!).getByRole('img', { name: 'PDF file' })).toBeTruthy()
    expect(within(rows[1]!).getByRole('img', { name: 'Image file' })).toBeTruthy()
    expect(within(rows[2]!).getByRole('img', { name: 'Document' })).toBeTruthy()
  })

  it('shows category › department, tags overflow and the uploader', () => {
    renderTable([
      { key: 'a', fileName: 'x.pdf', majorHead: 'Professional', minorHead: 'HR', tags: ['t1', 't2', 't3', 't4'], uploadedBy: 'mock-user' },
    ])
    const row = screen.getAllByRole('row')[1]!
    expect(within(row).getAllByText('Professional › HR').length).toBeGreaterThan(0)
    expect(within(row).getByText('+2')).toBeTruthy()
    expect(within(row).getByText('mock-user')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Uploaded By' })).toBeTruthy()
  })

  it('leaves out the uploader column when no row has an uploader', () => {
    renderTable([{ key: 'a', fileName: 'x.pdf', tags: [] }])
    expect(screen.queryByRole('columnheader', { name: 'Uploaded By' })).toBeNull()
  })

  it('offers a per-row actions menu that opens the details', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    renderTable([{ key: 'a', fileName: 'x.pdf', tags: [] }], { onOpen })
    await user.click(screen.getByRole('button', { name: 'More actions for x.pdf' }))
    await user.click(await screen.findByRole('menuitem', { name: 'View details' }))
    expect(onOpen).toHaveBeenCalledWith('a')
  })
})

describe('DocumentResultsTable: optimistic rows', () => {
  it('marks an unconfirmed row "Syncing" and keeps it out of selection and select-all', () => {
    const rows: DocumentRecord[] = [
      { key: 'pending-1', fileName: 'new.pdf', tags: [], pending: true },
      { key: 'row-0', fileName: 'old.pdf', tags: [] },
    ]
    renderTable(rows, { selectedKeys: new Set(['row-0']) })

    const pendingRow = screen.getByText('new.pdf').closest('[role="row"]') as HTMLElement
    expect(within(pendingRow).getByText('Syncing')).toBeTruthy()
    expect((within(pendingRow).getByRole('checkbox') as HTMLInputElement).disabled).toBe(true)

    // Everything that CAN be selected is selected, so the header shows "all".
    const all = screen.getByRole('checkbox', { name: 'Select all rows on this page' }) as HTMLInputElement
    expect(all.checked).toBe(true)
  })
})
