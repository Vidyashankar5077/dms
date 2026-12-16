import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { apiClient } from '@/services/apiClient'
import { saveSession } from '@/services/sessionPersistence'
import DashboardPage from './DashboardPage'
import DocumentDetailsPage from './DocumentDetailsPage'

const original = apiClient.defaults.adapter

/** SYNTHETIC rows in the candidate layout (see adapters/searchAdapters.ts). */
const rows = [
  { major_head: 'Professional', minor_head: 'HR', document_date: '15-12-2026', document_remarks: 'Employee contract', tags: [{ tag_name: 'HR' }, { tag_name: 'Signed' }] },
]

function Probe() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{`${pathname}${search}`}</p>
}

function renderApp() {
  apiClient.defaults.adapter = (async (config: InternalAxiosRequestConfig) => ({
    data: { data: rows, recordsFiltered: 10 },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })) as AxiosAdapter
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Probe />
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/documents/details" element={<DocumentDetailsPage />} />
            <Route path="/search" element={<p>search page</p>} />
            <Route path="/upload" element={<p>upload page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('dashboard navigation', () => {
  it('opens the matching document list from a stat card', async () => {
    const user = userEvent.setup()
    renderApp()
    const card = within(await screen.findByTestId('stat-Personal'))
    await user.click(card.getByRole('link', { name: /personal/i }))
    expect(screen.getByTestId('where').textContent).toBe('/search?major=Personal')
  })

  it('opens the upload page from the upload card', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('link', { name: /upload document/i }))
    expect(screen.getByTestId('where').textContent).toBe('/upload')
  })

  it('opens a document details page from a recent row, and filters by tag from there', async () => {
    const user = userEvent.setup()
    renderApp()
    const recent = within(await screen.findByTestId('recent-documents'))
    await user.click(await recent.findByRole('link', { name: 'Employee contract' }))

    expect(screen.getByTestId('where').textContent).toBe('/documents/details')
    const info = within(await screen.findByTestId('document-info'))
    expect(info.getByText('Employee contract')).toBeTruthy()
    expect(info.getByText('15 Dec 2026')).toBeTruthy()

    await user.click(info.getByRole('link', { name: /Signed/ }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/search?tag=Signed'))
  })

  it('shows a helpful state when the details page is opened with no document', () => {
    apiClient.defaults.adapter = original
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/documents/details']}>
          <DocumentDetailsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('No document selected')).toBeTruthy()
  })

  it('shows the file name from the file URL as the name, since the API sends none', () => {
    const document = {
      key: '496',
      tags: [],
      fileUrl: 'https://files.example.invalid/2026/12/scan%20copy.pdf?signature=abc',
    }
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[{ pathname: '/documents/details', state: { document } }]}>
          <DocumentDetailsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const info = within(screen.getByTestId('document-info'))
    expect(info.getByText('scan copy.pdf')).toBeTruthy()
  })
})
