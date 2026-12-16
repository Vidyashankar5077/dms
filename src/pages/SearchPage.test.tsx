import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import type { SearchRequest } from '@/schemas/api/search'
import { apiClient } from '@/services/apiClient'
import { saveSession } from '@/services/sessionPersistence'
import SearchPage from './SearchPage'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

const original = apiClient.defaults.adapter

/**
 * SYNTHETIC rows in the candidate layout (see adapters/searchAdapters.ts); the
 * real response has not been observed yet.
 */
function makeRows(count: number, offset = 0) {
  return Array.from({ length: count }, (_, i) => ({
    major_head: 'Professional',
    minor_head: 'Accounts',
    document_date: '12-02-2024',
    document_remarks: `Invoice ${offset + i + 1}`,
    tags: [{ tag_name: 'RMC' }],
  }))
}

type Handler = (request: SearchRequest) => unknown

function install(handler: Handler) {
  const requests: SearchRequest[] = []
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const request = JSON.parse(String(config.data)) as SearchRequest
    requests.push(request)
    return { data: await handler(request), status: 200, statusText: 'OK', headers: {}, config }
  }
  apiClient.defaults.adapter = adapter
  return requests
}

const searchBox = () => screen.getByLabelText('Search (Keyword)') as HTMLInputElement
const checkbox = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement

/** The page also has a (non-error) notice with role=alert, so target the error by its title. */
async function findErrorAlert() {
  const title = await screen.findByText('Could not load documents')
  return title.closest('[role="alert"]') as HTMLElement
}

function Location() {
  const { search } = useLocation()
  return <output data-testid="location">{search}</output>
}

function renderPage(initial = '/search') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initial]}>
          <SearchPage />
          <Location />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('SearchPage', () => {
  it('searches with the Postman defaults on load and lists the rows', async () => {
    const requests = install(() => ({ data: makeRows(3), recordsFiltered: 3 }))
    renderPage()

    expect(await screen.findByText('Invoice 1')).toBeTruthy()
    const postmanDefaults = {
      major_head: '',
      minor_head: '',
      from_date: '',
      to_date: '',
      tags: [],
      uploaded_by: '',
      start: 0,
      length: 10,
      filterId: '',
      search: { value: '' },
    }
    // A one-row probe learns the total (3); the page is then read from the end of the 3 rows.
    expect(requests).toEqual([{ ...postmanDefaults, length: 1 }, { ...postmanDefaults, length: 3 }])
    expect(screen.getByText('3 documents found')).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(4) // header + 3
    // Newest first: the server lists oldest-first, so the page is reversed.
    const order = screen.getAllByRole('row').slice(1).map((row) => /Invoice \d/.exec(row.textContent ?? '')?.[0])
    expect(order).toEqual(['Invoice 3', 'Invoice 2', 'Invoice 1'])
  })

  it('shows loading skeletons while the request is in flight', async () => {
    let release: (value: unknown) => void = () => {}
    let held = false
    install(() => {
      if (held) return { data: makeRows(1), recordsFiltered: 1 } // the page request that follows the probe
      held = true
      return new Promise((resolve) => (release = resolve))
    })
    renderPage()

    expect(await screen.findByRole('status', { name: 'Loading results' })).toBeTruthy()
    release({ data: makeRows(1), recordsFiltered: 1 })
    expect(await screen.findByText('Invoice 1')).toBeTruthy()
    expect(screen.queryByRole('status', { name: 'Loading results' })).toBeNull()
  })

  it('restores filters and page from the URL', async () => {
    const requests = install(() => ({ data: makeRows(2, 20), recordsFiltered: 45 }))
    renderPage('/search?q=audit&major=Professional&minor=HR&tag=RMC&from=2024-01-01&page=3&size=10')

    await screen.findByText('Invoice 21')
    expect(requests[0]).toMatchObject({ search: { value: 'audit' }, start: 0, length: 1 }) // the total probe
    // Page 3 of 45 rows, newest first: rows 15–24 counted from the oldest.
    expect(requests.at(-1)).toMatchObject({
      major_head: 'Professional',
      minor_head: 'HR',
      from_date: '2024-01-01',
      tags: [{ tag_name: 'RMC' }],
      search: { value: 'audit' },
      start: 15,
      length: 10,
    })
    expect(searchBox().value).toBe('audit')
    expect(screen.getByText('Showing 21–22 of 45')).toBeTruthy()
  })

  it('applies the typed search, returns to page 1 and records it in the URL', async () => {
    const user = userEvent.setup()
    const requests = install((req) => ({ data: makeRows(2), recordsFiltered: req.search.value ? 2 : 12 }))
    renderPage('/search?page=2')
    await screen.findByText('Invoice 1')

    await user.type(screen.getByLabelText('Search (Keyword)'), 'invoice')
    await user.click(screen.getByRole('button', { name: 'Search Documents' }))

    await waitFor(() => expect(requests.at(-1)).toMatchObject({ search: { value: 'invoice' }, start: 0 }))
    expect(screen.getByTestId('location').textContent).toBe('?q=invoice')
    
  })

  it('pages with a row offset and changes the page size', async () => {
    const user = userEvent.setup()
    // A server holding 95 documents, oldest first (Invoice 1 … Invoice 95).
    const requests = install((req) => ({
      data: makeRows(Math.max(0, Math.min(req.length, 95 - req.start)), req.start),
      recordsFiltered: 95,
    }))
    renderPage()
    await screen.findByText('Invoice 95') // newest first
    expect(screen.getByText('Showing 1–10 of 95')).toBeTruthy()
    expect(requests.at(-1)).toMatchObject({ start: 85, length: 10 })

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByText('Invoice 85')
    expect(requests.at(-1)).toMatchObject({ start: 75, length: 10 })

    await user.click(screen.getByRole('button', { name: 'Last page' }))
    await screen.findByText('Invoice 5') // the oldest five documents
    expect(requests.at(-1)).toMatchObject({ start: 0, length: 5 })
    expect(button('Next page').disabled).toBe(true)

    await user.click(screen.getByRole('button', { name: 'First page' }))
    await screen.findByText('Invoice 95')
    expect(button('Previous page').disabled).toBe(true)
  })

  it('offers only previous/next when the server reports no total', async () => {
    const user = userEvent.setup()
    install((req) => ({ data: makeRows(req.start === 0 ? 10 : 4, req.start) }))
    renderPage()
    await screen.findByText('Invoice 1')

    expect(screen.queryByRole('button', { name: 'Last page' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByText('Invoice 11')
    // A short page must be the last one.
    expect(button('Next page').disabled).toBe(true)
    expect(screen.getByText('Showing 11–14')).toBeTruthy()
  })

  it('clears every filter and searches again', async () => {
    const user = userEvent.setup()
    const requests = install((req) => ({ data: makeRows(1), recordsFiltered: req.search.value ? 12 : 1 }))
    renderPage('/search?q=audit&tag=RMC&page=2')
    await screen.findByText('Invoice 1')

    await user.click(screen.getByRole('button', { name: 'Clear Filters' }))

    await waitFor(() => expect(requests.at(-1)).toMatchObject({ search: { value: '' }, tags: [], start: 0 }))
    expect(searchBox().value).toBe('')
    expect(screen.getByTestId('location').textContent).toBe('')
  })

  it('explains an empty result and offers to clear filters', async () => {
    const user = userEvent.setup()
    install((req) => ({ data: req.search.value ? [] : makeRows(1), recordsFiltered: req.search.value ? 0 : 1 }))
    renderPage('/search?q=nothing')

    expect(await screen.findByText('No documents match your filters')).toBeTruthy()
    // Both the form and the empty state offer "Clear filters"; the empty-state one is inside the results card.
    const buttons = screen.getAllByRole('button', { name: 'Clear Filters' })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[1]!)
    await screen.findByText('Invoice 1')
    expect(screen.getByTestId('location').textContent).toBe('')
  })

  it('distinguishes "no documents at all" from "no matches"', async () => {
    install(() => ({ data: [], recordsFiltered: 0 }))
    renderPage()
    expect(await screen.findByText('No documents yet')).toBeTruthy()
  })

  it('handles a page past the end', async () => {
    const user = userEvent.setup()
    const requests = install((req) => ({ data: req.start === 0 ? makeRows(1) : [], recordsFiltered: 1 }))
    renderPage('/search?page=4')

    expect(await screen.findByText('There is nothing on this page')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Go to first page' }))
    expect(await screen.findByText('Invoice 1')).toBeTruthy()
    expect(requests.at(-1)?.start).toBe(0)
  })

  it('shows the server message on a rejected search and recovers on retry', async () => {
    const user = userEvent.setup()
    let fail = true
    install(() => (fail ? { status: false, message: 'Search is temporarily unavailable' } : { data: makeRows(1) }))
    renderPage()

    const alert = await findErrorAlert()
    expect(within(alert).getByText('Search is temporarily unavailable')).toBeTruthy()

    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Invoice 1')).toBeTruthy()
  })

  it('reports an unrecognised response as a structure, never as values', async () => {
    install(() => ({ result: { rows: [{ name: 'secret-file.pdf' }] } }))
    renderPage()

    const alert = await findErrorAlert()
    expect(within(alert).getByText('The search results came back in an unrecognised format.')).toBeTruthy()
    expect(alert.textContent).toContain('result')
    expect(alert.textContent).not.toContain('secret-file.pdf')
  })

  it('selects rows individually and all at once', async () => {
    const user = userEvent.setup()
    install(() => ({ data: makeRows(3), recordsFiltered: 3 }))
    renderPage()
    await screen.findByText('Invoice 1')

    await user.click(screen.getByRole('checkbox', { name: 'Select row 2' }))
    expect(checkbox('Select row 2').checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Clear selection (1)' })).toBeTruthy()
    expect(checkbox('Select all rows on this page').indeterminate).toBe(true)

    await user.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }))
    expect(screen.getByRole('button', { name: 'Clear selection (3)' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Clear selection (3)' }))
    expect(screen.queryByRole('button', { name: /Clear selection/ })).toBeNull()
  })

  it('sends the "Uploaded by" filter in the existing uploaded_by field and keeps it in the URL', async () => {
    const user = userEvent.setup()
    const requests = install(() => ({ data: makeRows(1), recordsFiltered: 1 }))
    renderPage()
    await screen.findByText('Invoice 1')

    expect(screen.queryByLabelText('Uploaded by')).toBeNull() // "More Filters" starts closed
    await user.click(screen.getByRole('button', { name: /More Filters/ }))
    await user.type(screen.getByLabelText('Uploaded by'), 'mock-user')
    await user.click(screen.getByRole('button', { name: 'Search Documents' }))

    await waitFor(() => expect(requests.at(-1)).toMatchObject({ uploaded_by: 'mock-user', start: 0 }))
    expect(screen.getByTestId('location').textContent).toBe('?by=mock-user')
  })

  it('opens "More Filters" by itself when the URL already carries one', async () => {
    install(() => ({ data: makeRows(1), recordsFiltered: 1 }))
    renderPage('/search?by=mock-user')
    expect((await screen.findByLabelText('Uploaded by')) as HTMLInputElement).toHaveProperty('value', 'mock-user')
  })

  it('shows insights counted from the loaded rows and says so', async () => {
    install(() => ({
      data: [
        { ...makeRows(1)[0], tags: [{ tag_name: 'RMC' }, { tag_name: 'Q1' }], document_date: '11-02-2026' },
        { ...makeRows(1, 1)[0], major_head: 'Personal', minor_head: 'John', tags: [{ tag_name: 'RMC' }] },
      ],
      recordsFiltered: 40,
    }))
    renderPage()
    await screen.findByText('Invoice 1')

    const region = screen.getByRole('region', { name: 'AI Insights' })
    const figure = (label: string) => within(region).getByText(label).parentElement?.querySelector('dd')?.textContent
    expect(figure('Documents')).toBe('40') // the server's own match count
    expect(figure('Categories')).toBe('2')
    expect(figure('Unique Tags')).toBe('2')
    expect(figure('Latest Document')).toBe('11 Feb 2026')
    expect(within(region).getByTestId('insights-note').textContent).toMatch(/on this page, not all 40 matches/)
    expect(within(region).getByTestId('insights-note').textContent).toMatch(/reports no analytics/)
  })

  it('shows no invented figures when the search fails', async () => {
    install(() => ({ status: false, message: 'nope' }))
    renderPage()
    await findErrorAlert()
    const region = screen.getByRole('region', { name: 'AI Insights' })
    expect(within(region).getAllByText('—').length).toBeGreaterThanOrEqual(4)
    expect(within(region).getByTestId('insights-note').textContent).toMatch(/No results to summarise/)
  })

  it('saves the current filters under a name and applies them again later', async () => {
    const user = userEvent.setup()
    const requests = install(() => ({ data: makeRows(1), recordsFiltered: 1 }))
    renderPage()
    await screen.findByText('Invoice 1')

    await user.type(screen.getByLabelText('Search (Keyword)'), 'audit')
    await user.click(screen.getByRole('button', { name: 'Save Filter' }))
    await user.type(await screen.findByLabelText('Name this filter'), 'Audit docs')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await user.click(screen.getByRole('button', { name: 'Clear Filters' }))
    await waitFor(() => expect(searchBox().value).toBe(''))

    await user.click(screen.getByRole('button', { name: /Saved Filters/ }))
    await user.click(await screen.findByRole('menuitem', { name: /^Audit docs/ }))

    await waitFor(() => expect(requests.at(-1)).toMatchObject({ search: { value: 'audit' }, start: 0 }))
    expect(screen.getByTestId('location').textContent).toBe('?q=audit')
    expect(JSON.parse(localStorage.getItem('dms.savedFilters.v1:9000000000') ?? '[]')).toHaveLength(1)
  })

  it('will not save an empty set of filters', async () => {
    const user = userEvent.setup()
    install(() => ({ data: makeRows(1), recordsFiltered: 1 }))
    renderPage()
    await screen.findByText('Invoice 1')

    await user.click(screen.getByRole('button', { name: 'Save Filter' }))
    await user.type(await screen.findByLabelText('Name this filter'), 'Nothing')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect((await screen.findByText('Set at least one filter before saving.')).getAttribute('role')).toBe('alert')
    expect(localStorage.getItem('dms.savedFilters.v1:9000000000')).toBeNull()
  })

  it('drops the selection when the page changes', async () => {
    const user = userEvent.setup()
    install((req) => ({
      data: makeRows(Math.max(0, Math.min(req.length, 30 - req.start)), req.start),
      recordsFiltered: 30,
    }))
    renderPage()
    await screen.findByText('Invoice 30')

    await user.click(screen.getByRole('checkbox', { name: 'Select row 1' }))
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    await screen.findByText('Invoice 20')

    expect(checkbox('Select row 11').checked).toBe(false)
    expect(screen.queryByRole('button', { name: /Clear selection/ })).toBeNull()
  })
})
