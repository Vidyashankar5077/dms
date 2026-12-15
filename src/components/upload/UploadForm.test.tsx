import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosAdapter } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { queryKeys } from '@/lib/queryKeys'
import { resetUploadTracker } from '@/lib/uploadTracker'
import { apiClient } from '@/services/apiClient'
import { saveSession } from '@/services/sessionPersistence'
import { UploadForm } from './UploadForm'

const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const original = apiClient.defaults.adapter

/** One shared client so the test can inspect the cache the form's optimistic update writes to. */
const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })

function controllable() {
  const pending: { ok: () => void; fail: (e: unknown) => void }[] = []
  const adapter: AxiosAdapter = (config) =>
    new Promise((resolve, reject) => {
      pending.push({
        ok: () => resolve({ data: { status: true }, status: 200, statusText: '', headers: {}, config }),
        fail: reject,
      })
    })
  apiClient.defaults.adapter = adapter
  return {
    calls: () => pending.length,
    succeed: (i = 0) => pending[i]?.ok(),
    failNetwork: (i = 0) => pending[i]?.fail(new AxiosError('Network Error', AxiosError.ERR_NETWORK)),
  }
}

function renderForm() {
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <UploadForm />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, container: HTMLElement, fileName = 'invoice.pdf') {
  await user.click(screen.getByRole('combobox', { name: /Category/ }))
  await user.click(await screen.findByRole('option', { name: 'Professional' }))
  await user.click(screen.getByRole('combobox', { name: /Department/ }))
  await user.click(await screen.findByRole('option', { name: 'Accounts' }))

  await user.click(screen.getByRole('button', { name: /Document date/ }))
  const popup = await screen.findByRole('dialog')
  const day = within(popup)
    .getAllByRole('button')
    .find((b) => /^\d{1,2}$/.test(b.textContent ?? '') && !b.hasAttribute('disabled'))
  await user.click(day as HTMLElement)

  const input = container.querySelector('input[type=file]') as HTMLInputElement
  await user.upload(input, new File(['%PDF-1.7 test'], fileName, { type: 'application/pdf' }))
  await screen.findByText(fileName)
}

beforeEach(() => {
  // Radix Select/Popover need these browser APIs, which jsdom lacks.
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.releasePointerCapture = vi.fn()
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
  client.clear()
  client.getMutationCache().clear()
  resetUploadTracker()
  vi.clearAllMocks()
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('UploadForm: optimistic submit', () => {
  it('lists the upload and empties the form the moment it is submitted, before the server answers', async () => {
    const user = userEvent.setup()
    const net = controllable()
    const { container } = renderForm()
    await fillForm(user, container)

    await user.click(screen.getByRole('button', { name: 'Upload document' }))

    // Immediately: a pending entry in the activity list, and a form ready for the next document.
    expect(await screen.findByRole('region', { name: 'Recent uploads' })).toBeTruthy()
    expect(await screen.findByText('invoice.pdf')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Upload progress for invoice.pdf' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: /Category/ }).textContent).toContain('Select category')
    expect((screen.getByRole('button', { name: 'Upload document' }) as HTMLButtonElement).disabled).toBe(false)
    expect(net.calls()).toBeLessThanOrEqual(1)

    await waitFor(() => expect(net.calls()).toBe(1))
    net.succeed()
    expect(await screen.findByText(/Find it in Search/)).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('Document uploaded', { description: 'invoice.pdf' })
  })

  it('puts a "Syncing" row into the cached results, and removes it again if the upload fails', async () => {
    const user = userEvent.setup()
    const net = controllable()
    const request = {
      major_head: '', minor_head: '', from_date: '', to_date: '', tags: [], uploaded_by: '',
      start: 0, length: 10, filterId: '', search: { value: '' },
    }
    const key = queryKeys.documents.search(request)
    client.setQueryData(key, { rows: [{ key: 'row-0', fileName: 'old.pdf', tags: [] }], total: 1, unmappedKeys: [], source: 'network' })
    const { container } = renderForm()
    await fillForm(user, container)

    await user.click(screen.getByRole('button', { name: 'Upload document' }))
    await waitFor(() => {
      const rows = (client.getQueryData(key) as { rows: { pending?: boolean }[] }).rows
      expect(rows[0]?.pending).toBe(true)
    })

    await waitFor(() => expect(net.calls()).toBe(1))
    net.failNetwork()
    await screen.findByText(/Unable to reach the server/)

    const after = client.getQueryData(key) as { rows: { key: string }[]; total: number }
    expect(after.rows.map((r) => r.key)).toEqual(['row-0'])
    expect(after.total).toBe(1)
  })

  it('keeps a failed upload with Retry and Edit again; Edit again puts the entries back in the form', async () => {
    const user = userEvent.setup()
    const net = controllable()
    const { container } = renderForm()
    await fillForm(user, container)
    await user.click(screen.getByRole('button', { name: 'Upload document' }))
    await waitFor(() => expect(net.calls()).toBe(1))
    net.failNetwork()

    expect(await screen.findByText(/Unable to reach the server/)).toBeTruthy()
    expect(screen.getByText('Nothing was added.')).toBeTruthy()
    expect(toast.error).toHaveBeenCalledWith('Upload failed: invoice.pdf', expect.anything())

    await user.click(screen.getByRole('button', { name: 'Edit again' }))
    expect(screen.getByRole('combobox', { name: /Category/ }).textContent).toContain('Professional')
    expect(screen.getByRole('combobox', { name: /Department/ }).textContent).toContain('Accounts')
    // the file is back in the dropzone (it is also still named in the activity list)
    expect(within(screen.getByRole('group', { name: 'Document file' })).getByText('invoice.pdf')).toBeTruthy()
  })

  it('Retry uploads the same file again and clears the failed entry', async () => {
    const user = userEvent.setup()
    const net = controllable()
    const { container } = renderForm()
    await fillForm(user, container)
    await user.click(screen.getByRole('button', { name: 'Upload document' }))
    await waitFor(() => expect(net.calls()).toBe(1))
    net.failNetwork()
    await screen.findByText(/Unable to reach the server/)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(net.calls()).toBe(2))
    expect(screen.queryByText(/Unable to reach the server/)).toBeNull()
    net.succeed(1)
    expect(await screen.findByText(/Find it in Search/)).toBeTruthy()
  })

  it('does not submit twice when the button is double-clicked', async () => {
    const user = userEvent.setup()
    const net = controllable()
    const { container } = renderForm()
    await fillForm(user, container)

    await user.dblClick(screen.getByRole('button', { name: 'Upload document' }))
    await waitFor(() => expect(net.calls()).toBeGreaterThanOrEqual(1))
    await new Promise((r) => setTimeout(r, 200))
    expect(net.calls()).toBe(1)
  })

  it('still validates before anything optimistic happens', async () => {
    const user = userEvent.setup()
    const net = controllable()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Upload document' }))
    expect(await screen.findByText('Select a category')).toBeTruthy()
    expect(net.calls()).toBe(0)
    expect(screen.queryByText('Recent uploads')).toBeNull()
  })
})
