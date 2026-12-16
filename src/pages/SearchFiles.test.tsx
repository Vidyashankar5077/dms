import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { demoExtensionFor, demoKindFor } from '@/demo/demoFiles'
import type { SearchRequest } from '@/schemas/api/search'
import { apiClient } from '@/services/apiClient'
import { saveBlob } from '@/services/fileService'
import { saveSession } from '@/services/sessionPersistence'
import { startZipJob } from '@/services/zipClient'
import type { ZipInput } from '@/workers/zipProtocol'
import SearchPage from './SearchPage'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))
vi.mock('@/services/fileService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/fileService')>()),
  saveBlob: vi.fn(),
}))
// jsdom has no Worker; the real worker is verified in the browser. Here we verify what the page asks it to do.
vi.mock('@/services/zipClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/zipClient')>()),
  startZipJob: vi.fn(),
}))

// jsdom cannot draw a PDF; the drawing itself is covered by PdfViewer.test and pdfPreview.test.
vi.mock('@/services/pdfPreview', () => ({
  openPdfPreview: vi.fn(async () => ({
    pageCount: 1,
    pageSize: async () => ({ width: 600, height: 800 }),
    render: () => ({ done: Promise.resolve(true), cancel: () => {} }),
    destroy: () => {},
  })),
}))

const original = apiClient.defaults.adapter

/** SYNTHETIC rows in the candidate layout; no file location, exactly like the unverified real response. */
function makeRows(count: number, offset = 0) {
  return Array.from({ length: count }, (_, i) => ({
    major_head: 'Professional',
    minor_head: 'Accounts',
    document_date: '12-02-2024',
    document_remarks: `Invoice ${offset + i + 1}`,
    tags: [{ tag_name: 'RMC' }],
  }))
}

function install(totalRows: number) {
  const requests: SearchRequest[] = []
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const request = JSON.parse(String(config.data)) as SearchRequest
    requests.push(request)
    const count = Math.max(0, Math.min(request.length, totalRows - request.start))
    return {
      data: { data: makeRows(count, request.start), recordsFiltered: totalRows },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }
  }
  apiClient.defaults.adapter = adapter
  return requests
}

function fakeJob(outcome?: Partial<{ added: number; failed: { name: string; reason: string }[] }>) {
  const cancel = vi.fn()
  vi.mocked(startZipJob).mockImplementation((inputs: ZipInput[]) => ({
    done: Promise.resolve({
      blob: new Blob(['zip']),
      added: outcome?.added ?? inputs.length,
      failed: outcome?.failed ?? [],
      bytes: 1234,
      inWorker: true,
    }),
    cancel,
  }))
  return cancel
}

/** Inputs of the most recent ZIP job the page started. */
const zipInputs = (): ZipInput[] => (vi.mocked(startZipJob).mock.calls.at(-1)?.[0] as ZipInput[] | undefined) ?? []

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/search']}>
          <SearchPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
/** 1-based row number (= remarks "Invoice N") of the first demo row of a kind among the first 10. */
const rowOfKind = (kind: 'pdf' | 'image' | 'unsupported') =>
  Array.from({ length: 10 }, (_, i) => i + 1).find((n) => demoKindFor(`row-${n - 1}`) === kind) as number

beforeEach(() => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:demo'), revokeObjectURL: vi.fn() }))
  vi.mocked(saveBlob).mockClear()
  vi.mocked(startZipJob).mockReset()
})
afterEach(() => {
  apiClient.defaults.adapter = original
  vi.unstubAllGlobals()
})

describe('files without a file location (the current API reality)', () => {
  it('disables preview and download and says why, instead of pretending', async () => {
    install(3)
    renderPage()
    await screen.findByText('Invoice 1')

    expect(screen.getByText('Preview and download are unavailable')).toBeTruthy()
    expect((button('Preview Invoice 1') as HTMLButtonElement).disabled).toBe(true)
    expect((button('Download Invoice 1') as HTMLButtonElement).disabled).toBe(true)
  })

  it('refuses a ZIP of documents that have no files, without starting a worker', async () => {
    const user = userEvent.setup()
    install(3)
    renderPage()
    await screen.findByText('Invoice 1')

    await user.click(screen.getByRole('checkbox', { name: 'Select row 1' }))
    await user.click(button(/Download Selected/))

    expect(await screen.findByText('No ZIP was created')).toBeTruthy()
    expect(screen.getByRole('alert', { name: '' }).textContent).toContain('None of these documents has a file')
    expect(startZipJob).not.toHaveBeenCalled()
  })
})

describe('demo files (labelled stand-ins)', () => {
  async function withDemo(totalRows = 10) {
    const user = userEvent.setup()
    const requests = install(totalRows)
    renderPage()
    await screen.findByText(`Invoice ${totalRows}`) // newest first: the last-numbered document is the top row
    await user.click(button('Use demo files'))
    return { user, requests }
  }

  it('says clearly that demo files are not the real documents', async () => {
    await withDemo()
    expect(screen.getByText('Demo files are on')).toBeTruthy()
    expect(screen.getByText(/not your stored documents/)).toBeTruthy()
    expect((button('Preview Invoice 1') as HTMLButtonElement).disabled).toBe(false)
  })

  it('previews a PDF in the page itself (not the browser viewer) and labels it as a demo', async () => {
    const { user } = await withDemo()
    const n = rowOfKind('pdf')
    // jsdom has no layout; the viewer draws pages as wide as its container, so give it one.
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
    await user.click(button(`Preview Invoice ${n}`))

    const viewer = await screen.findByRole('document', { name: `PDF preview: Invoice ${n}` })
    expect(viewer.tagName).toBe('DIV') // no <iframe>: that depends on the browser having an inline PDF viewer
    expect(await screen.findByLabelText('Page 1 of 1')).toBeTruthy()
    width.mockRestore()
    expect(screen.getByText(/Demo file: generated in your browser/)).toBeTruthy()
  })

  it('previews an image in the modal', async () => {
    const { user } = await withDemo()
    const n = rowOfKind('image')
    await user.click(button(`Preview Invoice ${n}`))

    const img = await screen.findByAltText(`Preview of Invoice ${n}`)
    expect(img.getAttribute('src')).toBe('blob:demo')
  })

  it('shows an explicit message for a file type it cannot preview, and still offers download', async () => {
    const { user } = await withDemo()
    const n = rowOfKind('unsupported')
    await user.click(button(`Preview Invoice ${n}`))

    expect(await screen.findByText('Preview is not available for this file type')).toBeTruthy()
    expect(screen.getByText(/Only PDF and image files can be previewed/)).toBeTruthy()
    expect((button('Download') as HTMLButtonElement).disabled).toBe(false)
  })

  it('steps through the page with Next and Previous', async () => {
    const { user } = await withDemo()
    await user.click(button('Preview Invoice 10')) // newest first: Invoice 10 is the first row of the page
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/1 of 10 on this page/)).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: /Previous/ }) as HTMLButtonElement).disabled).toBe(true)

    await user.click(within(dialog).getByRole('button', { name: /Next/ }))
    expect(await within(dialog).findByText(/2 of 10 on this page/)).toBeTruthy()
  })

  it('downloads one document under a sensible name with the right extension', async () => {
    const { user } = await withDemo()
    const n = rowOfKind('pdf')
    await user.click(button(`Download Invoice ${n}`))

    await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1))
    const [blob, name] = vi.mocked(saveBlob).mock.calls[0] as [Blob, string]
    expect(name).toBe(`Demo Invoice ${n}.pdf`)
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(200)
  })

  it('zips only the selected rows, in the worker, and saves the archive', async () => {
    const { user } = await withDemo()
    fakeJob()
    await user.click(screen.getByRole('checkbox', { name: 'Select row 2' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select row 4' }))
    await user.click(button(/Download Selected/))

    await screen.findByText('ZIP ready')
    const inputs = vi.mocked(startZipJob).mock.calls[0]?.[0] as ZipInput[]
    // Newest first: table rows 2 and 4 are Invoice 9 and Invoice 7.
    expect(inputs.map((i) => i.name)).toEqual([9, 7].map((n) => `Demo Invoice ${n}.${demoExtensionFor(demoKindFor(`row-${n - 1}`))}`))
    expect(inputs.every((i) => i.source.kind === 'demo')).toBe(true)
    expect(vi.mocked(saveBlob).mock.calls[0]?.[1]).toMatch(/^selected-documents-\d{8}-\d{4}\.zip$/)
    expect(screen.getByText(/Demo mode: this ZIP contains generated stand-in files/)).toBeTruthy()
  })

  it('zips ALL matching results, not just the visible page', async () => {
    const { user, requests } = await withDemo(25)
    fakeJob()
    await user.click(button(/Download All/))

    await screen.findByText('ZIP ready')
    const inputs = vi.mocked(startZipJob).mock.calls[0]?.[0] as ZipInput[]
    expect(inputs).toHaveLength(25)
    // After the visible page: one request covering all 25 rows (the window is capped at the total).
    expect(requests.at(-1)).toMatchObject({ start: 0, length: 25 })
  })

  it('reports files that could not be downloaded without failing the whole ZIP', async () => {
    const { user } = await withDemo()
    fakeJob({ added: 1, failed: [{ name: 'Demo Invoice 4', reason: 'The file was not found on the server (it may have been removed).' }] })
    await user.click(screen.getByRole('checkbox', { name: 'Select row 2' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select row 4' }))
    await user.click(button(/Download Selected/))

    expect(await screen.findByText('ZIP ready')).toBeTruthy()
    expect(screen.getByText('Demo Invoice 4')).toBeTruthy()
    expect(screen.getByText(/could not be downloaded and are not in the ZIP/)).toBeTruthy()
  })

  it('cancels a running ZIP through the worker', async () => {
    const { user } = await withDemo()
    const cancel = vi.fn()
    vi.mocked(startZipJob).mockImplementation(() => ({
      done: new Promise((_, reject) => cancel.mockImplementation(() => reject(Object.assign(new Error('x'), { name: 'AbortError' })))),
      cancel,
    }))
    await user.click(screen.getByRole('checkbox', { name: 'Select row 2' }))
    await user.click(button(/Download Selected/))

    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(cancel).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(saveBlob).not.toHaveBeenCalled()
  })

  it('asks before starting a very large ZIP', async () => {
    const { user, requests } = await withDemo(450)
    fakeJob()
    await user.click(button(/Download All/))

    expect(await screen.findByText('Download 450 files as one ZIP?')).toBeTruthy()
    expect(startZipJob).not.toHaveBeenCalled()

    await user.click(button('Create ZIP'))
    await screen.findByText('ZIP ready')
    expect(zipInputs()).toHaveLength(450)
    // 450 rows, read from the end in pages of 100: four full requests and a last one of 50.
    expect(requests.filter((r) => r.length === 100)).toHaveLength(4)
    expect(requests.filter((r) => r.length === 50)).toHaveLength(1)
  })
})
