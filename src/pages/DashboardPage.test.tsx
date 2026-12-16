import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { AxiosError } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import type { SearchRequest } from '@/schemas/api/search'
import { apiClient } from '@/services/apiClient'
import { saveSession } from '@/services/sessionPersistence'
import DashboardPage from './DashboardPage'

const original = apiClient.defaults.adapter

/** SYNTHETIC rows in the candidate layout (see adapters/searchAdapters.ts); the real response is unobserved. */
const rows = [
  { file_name: 'x', major_head: 'Professional', minor_head: 'HR', document_date: '15-12-2026', document_remarks: 'Employee contract', tags: [{ tag_name: 'HR' }, { tag_name: 'Contract' }, { tag_name: 'Signed' }] },
  { major_head: 'Personal', minor_head: 'John', document_date: '14-12-2026', document_remarks: 'ID proof', tags: [] },
]

type Handler = (request: SearchRequest) => unknown

function install(handler: Handler) {
  const requests: SearchRequest[] = []
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const request = JSON.parse(String(config.data)) as SearchRequest
    requests.push(request)
    const data = await handler(request)
    return { data, status: 200, statusText: 'OK', headers: {}, config }
  }
  apiClient.defaults.adapter = adapter
  return requests
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

/** Totals by filter, as a DataTables-style server would report them. */
const totals = (request: SearchRequest) => {
  if (request.from_date) return 247
  if (request.major_head === 'Personal') return 1024
  if (request.major_head === 'Professional') return 1462
  return 2486
}

beforeEach(() => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('DashboardPage', () => {
  it('shows loading placeholders first', () => {
    install(() => new Promise(() => {}))
    renderPage()
    expect(screen.getByRole('status', { name: 'Loading Total Documents' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'Loading chart' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'Loading results' })).toBeTruthy()
  })

  it('shows the totals the server reports, a real share, the chart and the recent rows', async () => {
    const requests = install((request) => ({ data: request.length === 1 ? rows.slice(0, 1) : rows, recordsFiltered: totals(request) }))
    renderPage()

    const stat = (name: string) => within(screen.getByTestId(`stat-${name}`))
    await waitFor(() => expect(stat('Total Documents').getByText('2,486')).toBeTruthy())
    expect(stat('Dated This Month').getByText('247')).toBeTruthy()
    expect(stat('Personal').getByText('1,024')).toBeTruthy()
    expect(stat('Personal').getByText('41%')).toBeTruthy() // 1024 / 2486
    expect(stat('Professional').getByText('1,462')).toBeTruthy()
    expect(stat('Professional').getByText('59%')).toBeTruthy()

    const chart = within(screen.getByTestId('category-chart'))
    expect(chart.getByRole('img', { name: /Personal 1,024, Professional 1,462/ })).toBeTruthy()
    expect(chart.getByText('2,486')).toBeTruthy() // centre = personal + professional

    const recent = within(screen.getByTestId('recent-documents'))
    await waitFor(() => expect(recent.getByText('Employee contract')).toBeTruthy())
    expect(recent.getByText('ID proof')).toBeTruthy()
    expect(recent.getByText('+1')).toBeTruthy()

    // Every figure is a one-row request for the filter, never an invented value.
    const month = requests.find((r) => r.from_date)
    expect(month?.to_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(month?.from_date).toMatch(/^\d{4}-\d{2}-01$/)
    expect(requests.some((r) => r.major_head === 'Personal' && r.length === 1)).toBe(true)
  })

  it('labels a figure unavailable, and draws no chart, when the server reports no total', async () => {
    install(() => ({ data: rows }))
    renderPage()

    await waitFor(() => expect(within(screen.getByTestId('stat-Total Documents')).getByText('Not reported by the API')).toBeTruthy())
    expect(within(screen.getByTestId('stat-Personal')).queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Category breakdown unavailable')).toBeTruthy()
    expect(screen.queryByText('2,486')).toBeNull()
  })

  it('treats an empty result as a genuine zero and shows the empty state', async () => {
    install(() => ({ data: [] }))
    renderPage()

    await waitFor(() => expect(within(screen.getByTestId('stat-Total Documents')).getByText('0')).toBeTruthy())
    expect(await screen.findByText('No documents yet')).toBeTruthy()
    expect(screen.getByText('No documents to chart yet.')).toBeTruthy()
  })

  it('shows an error with retry when the service is unreachable', async () => {
    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    }
    renderPage()

    expect(await screen.findByText('Could not load recent documents', {}, { timeout: 5000 })).toBeTruthy()
    expect(within(screen.getByTestId('stat-Total Documents')).getByText('Could not load')).toBeTruthy()
    expect(screen.getByText('Could not load the category breakdown')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /retry|try again/i }).length).toBeGreaterThan(0)
  })
})
