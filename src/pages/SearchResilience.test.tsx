import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OfflineIndicator } from '@/components/common'
import { AuthProvider } from '@/context/AuthProvider'
import type { SearchApiRequest } from '@/schemas/api/search'
import { apiClient } from '@/services/apiClient'
import { saveSession } from '@/services/sessionPersistence'
import SearchPage from './SearchPage'

const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const original = apiClient.defaults.adapter
const onLineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine')

const rowsFor = (start: number, count: number, label = 'Invoice') =>
  Array.from({ length: count }, (_, i) => ({
    major_head: 'Professional',
    minor_head: 'Accounts',
    document_date: '12-02-2024',
    document_remarks: `${label} ${start + i + 1}`,
    tags: [{ tag_name: 'RMC' }],
  }))

/** A server with `total` documents that can be switched off. */
function server(total: number) {
  const state = { down: false, label: 'Invoice', requests: [] as SearchApiRequest[] }
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    if (state.down) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    const request = JSON.parse(String(config.data)) as SearchApiRequest
    state.requests.push(request)
    const count = Math.max(0, Math.min(request.length, total - request.start))
    return {
      data: { data: rowsFor(request.start, count, state.label), recordsFiltered: total },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }
  }
  apiClient.defaults.adapter = adapter
  return state
}

function renderPage(initial = '/search') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initial]}>
          <OfflineIndicator />
          <SearchPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

const setBrowserOnline = (online: boolean) => {
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true })
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  })
}

beforeEach(() => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
  vi.clearAllMocks()
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
})
afterEach(() => {
  apiClient.defaults.adapter = original
  if (onLineDescriptor) Object.defineProperty(Navigator.prototype, 'onLine', onLineDescriptor)
  Reflect.deleteProperty(navigator, 'onLine')
  vi.restoreAllMocks()
})

describe('SearchPage with 1,000+ results', () => {
  it('shows a 1,000-row page from ten API requests while keeping the DOM small', async () => {
    const s = server(2500)
    const { container } = renderPage('/search?size=1000')

    // The server lists oldest-first, so the newest 1,000 of 2,500 (Invoice 2500 … 1501) are read from the end.
    expect(await screen.findByText('Invoice 2500')).toBeTruthy()
    expect(screen.getByText('Showing 1–1000 of 2,500')).toBeTruthy()

    // One one-row probe for the total, then ten requests of 100 covering rows 1500–2499.
    expect(s.requests).toHaveLength(11)
    expect(s.requests[0]).toMatchObject({ start: 0, length: 1 })
    const chunks = s.requests.slice(1)
    expect(chunks.every((r) => r.length === 100)).toBe(true)
    expect(chunks.map((r) => r.start).sort((a, b) => a - b)).toEqual([1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400])

    expect(screen.getByRole('table').getAttribute('aria-rowcount')).toBe('1001')
    expect(container.querySelectorAll('[role="row"]').length).toBeLessThan(40)
    expect(screen.queryByText('Invoice 1600')).toBeNull() // row 900 of this page: in the data, not in the DOM
  })

  it('selects all 1,000 rows at once and offers one ZIP for them', async () => {
    const user = userEvent.setup()
    server(1500)
    renderPage('/search?size=1000')
    await screen.findByText('Invoice 1500')

    await user.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }))
    expect(screen.getByRole('button', { name: 'Clear selection (1000)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Download Selected/ })).toBeTruthy()
  })

  it('moves to the second page of a 1,000-row page size with the right offset', async () => {
    const user = userEvent.setup()
    const s = server(1500)
    renderPage('/search?size=1000')
    await screen.findByText('Invoice 1500')
    const before = s.requests.length

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    // Page 2 is the OLDEST 500 documents: Invoice 500 … Invoice 1.
    expect(await screen.findByText('Invoice 500')).toBeTruthy()
    expect(screen.getByText('Showing 1001–1500 of 1,500')).toBeTruthy()
    const chunks = s.requests.slice(before).filter((r) => r.length === 100)
    expect(chunks.map((r) => r.start).sort((a, b) => a - b)).toEqual([0, 100, 200, 300, 400])
  })

  it('offers the large page sizes', async () => {
    // Radix Select needs these browser APIs, which jsdom lacks.
    Element.prototype.scrollIntoView = vi.fn()
    Element.prototype.hasPointerCapture = vi.fn(() => false)
    Element.prototype.releasePointerCapture = vi.fn()
    const user = userEvent.setup()
    server(30)
    renderPage()
    await screen.findByText('Invoice 30')
    await user.click(screen.getByRole('combobox', { name: 'Rows per page' }))
    const options = within(await screen.findByRole('listbox')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['10', '25', '50', '100', '250', '500', '1000'])
  })
})

describe('SearchPage offline fallback', () => {
  async function loadThenGoOffline(s: ReturnType<typeof server>) {
    const first = renderPage()
    await screen.findByText('Invoice 1')
    await waitFor(() => expect(s.requests.length).toBe(2)) // the total probe, then the page itself
    // Give the fire-and-forget save a moment to land in IndexedDB.
    await new Promise((resolve) => setTimeout(resolve, 100))
    first.unmount()
    s.down = true
  }

  it('shows the saved results with an offline banner when the network is down', async () => {
    const s = server(3)
    await loadThenGoOffline(s)

    renderPage()
    expect(await screen.findByText('Invoice 1')).toBeTruthy()
    expect(screen.getByText('The server could not be reached')).toBeTruthy()
    expect(screen.getByText(/Showing results saved/)).toBeTruthy()
    expect(screen.getByText('3 documents found (saved copy)')).toBeTruthy()
    expect(screen.queryByText('Could not load documents')).toBeNull()
  })

  it('says "You are offline" and shows the header indicator when the browser reports it', async () => {
    const s = server(3)
    await loadThenGoOffline(s)
    setBrowserOnline(false)

    renderPage()
    expect(await screen.findByText('You are offline')).toBeTruthy()
    expect(screen.getAllByRole('status').some((el) => el.textContent === 'Offline')).toBe(true)
  })

  it('refreshes by itself when the connection returns, and says so', async () => {
    const s = server(3)
    await loadThenGoOffline(s)
    renderPage()
    await screen.findByText('The server could not be reached')

    s.down = false
    s.label = 'Fresh'
    setBrowserOnline(false)
    setBrowserOnline(true)

    expect(await screen.findByText('Fresh 1')).toBeTruthy()
    expect(screen.queryByText('The server could not be reached')).toBeNull()
    expect(toast.success).toHaveBeenCalledWith('Back online', { description: 'The results were refreshed.' })
  })

  it('"Try again now" retries immediately', async () => {
    const user = userEvent.setup()
    const s = server(3)
    await loadThenGoOffline(s)
    renderPage()
    await screen.findByText('The server could not be reached')

    s.down = false
    s.label = 'Retried'
    await user.click(screen.getByRole('button', { name: 'Try again now' }))
    expect(await screen.findByText('Retried 1')).toBeTruthy()
  })

  it('shows the normal error, with no saved copy to offer, for a search never run before', async () => {
    const s = server(3)
    s.down = true
    renderPage('/search?q=never-searched')
    expect(await screen.findByText('Could not load documents', {}, { timeout: 5000 })).toBeTruthy()
    expect(screen.queryByText(/Showing results saved/)).toBeNull()
  })
})

describe('OfflineIndicator', () => {
  it('is invisible while online and appears on the offline event', () => {
    render(<OfflineIndicator />)
    expect(screen.queryByText('Offline')).toBeNull()
    setBrowserOnline(false)
    expect(screen.getByText('Offline')).toBeTruthy()
    setBrowserOnline(true)
    expect(screen.queryByText('Offline')).toBeNull()
  })
})
