import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { AxiosError, type AxiosAdapter } from 'axios'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { queryClient } from '@/lib/queryClient'
import { queryKeys } from '@/lib/queryKeys'
import { resetUploadTracker } from '@/lib/uploadTracker'
import type { UploadFormValues } from '@/schemas/upload'
import { apiClient } from '@/services/apiClient'
import { buildSearchRequest } from '@/services/searchRequest'
import { saveSession } from '@/services/sessionPersistence'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import { useUploadDocument, useUploads } from './useUploadDocument'
import type { SearchQueryData } from './useDocumentSearch'

const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const original = apiClient.defaults.adapter

const newFile = (name = 'a.pdf') => new File(['%PDF-1.7'], name, { type: 'application/pdf' })
const makeValues = (overrides: Partial<UploadFormValues> = {}): UploadFormValues => ({
  documentDate: new Date(2024, 1, 12),
  majorHead: 'Professional',
  minorHead: 'Accounts',
  tags: ['RMC'],
  remarks: '',
  file: newFile(),
  ...overrides,
})

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
}

const useBoth = () => ({ ...useUploadDocument(), uploads: useUploads() })

/** A transport whose uploads finish (or fail) only when told to. */
function controllableAdapter() {
  const pending: { resolve: () => void; reject: (e: unknown) => void }[] = []
  const adapter: AxiosAdapter = (config) =>
    new Promise((resolve, reject) => {
      pending.push({
        resolve: () => resolve({ data: { status: true }, status: 200, statusText: '', headers: {}, config }),
        reject,
      })
      config.signal?.addEventListener?.('abort', () =>
        reject(Object.assign(new AxiosError('canceled', AxiosError.ERR_CANCELED, config), { __CANCEL__: true })),
      )
    })
  return {
    adapter,
    calls: () => pending.length,
    finish: (index = 0) => pending[index]?.resolve(),
    failNetwork: (index = 0) => pending[index]?.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK)),
  }
}

const firstPageRequest = buildSearchRequest(EMPTY_FILTERS, 1, 10)
const seedPage = (): SearchQueryData => ({
  rows: [{ key: 'row-0', fileName: 'old.pdf', tags: [] }],
  total: 1,
  unmappedKeys: [],
  sampleShape: undefined,
  source: 'network',
})
const seedSearch = () => {
  const data = seedPage()
  queryClient.setQueryData(queryKeys.documents.search(firstPageRequest), data)
  return data
}
const searchData = () => queryClient.getQueryData<SearchQueryData>(queryKeys.documents.search(firstPageRequest))

beforeEach(() => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
  queryClient.clear()
  queryClient.getMutationCache().clear()
  resetUploadTracker()
  vi.clearAllMocks()
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('useUploadDocument: submitting', () => {
  it('ignores duplicate submissions of the same file before React re-renders (regression: double-click)', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const { result } = renderHook(useBoth, { wrapper })
    const values = makeValues()

    let ids: (string | null)[] = []
    act(() => {
      ids = [result.current.upload(values), result.current.upload(values), result.current.upload(values)]
    })
    expect(ids[0]).toEqual(expect.any(String))
    expect(ids.slice(1)).toEqual([null, null])

    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.finish())
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('success'))
    expect(transport.calls()).toBe(1)
  })

  it('lists the upload as pending immediately and allows other files to be uploaded meanwhile', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues({ file: newFile('one.pdf') })))
    await waitFor(() => expect(result.current.uploads).toHaveLength(1))
    expect(result.current.uploads[0]?.status).toBe('pending')

    act(() => void result.current.upload(makeValues({ file: newFile('two.pdf') })))
    await waitFor(() => expect(transport.calls()).toBe(2))
    expect(result.current.uploads.map((u) => u.status)).toEqual(['pending', 'pending'])
  })

  it('refuses to upload without a session', () => {
    localStorage.clear()
    const { result } = renderHook(useBoth, { wrapper: ({ children }) => wrapper({ children }) })
    let id: string | null = 'x'
    act(() => {
      id = result.current.upload(makeValues())
    })
    expect(id).toBeNull()
    expect(toast.error).toHaveBeenCalled()
  })
})

describe('useUploadDocument: user_id sent with the document', () => {
  /** Runs one upload and returns the `user_id` found in the multipart `data` field. */
  async function sentUserId(): Promise<unknown> {
    let sent: unknown
    apiClient.defaults.adapter = (config) => {
      sent = JSON.parse(String((config.data as FormData).get('data')))
      return Promise.resolve({ data: { status: true }, status: 200, statusText: '', headers: {}, config })
    }
    const { result } = renderHook(useBoth, { wrapper })
    act(() => void result.current.upload(makeValues()))
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('success'))
    return (sent as { user_id: unknown }).user_id
  }

  it("sends the server's user_id from the login, not the mobile number", async () => {
    saveSession({ token: 'tok', mobileNumber: '9000000000', userId: 'nitin', userName: 'Nitin' })
    expect(await sentUserId()).toBe('nitin')
  })

  it('falls back to the mobile number for a session saved before user_id was kept', async () => {
    saveSession({ token: 'tok', mobileNumber: '9000000000' })
    expect(await sentUserId()).toBe('9000000000')
  })
})

describe('useUploadDocument: optimistic update and rollback', () => {
  it('adds a "Syncing" row to the cached first page before the server answers', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    seedSearch()
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues({ file: newFile('new.pdf') })))
    await waitFor(() => expect(searchData()?.rows[0]?.pending).toBe(true))

    expect(searchData()?.rows.map((r) => r.fileName)).toEqual(['new.pdf', 'old.pdf'])
    expect(searchData()?.total).toBe(2)
    expect(transport.calls()).toBeLessThanOrEqual(1) // the page is shown first; the request follows
  })

  it('invalidates documents and tags once the upload succeeds, and leaves unrelated queries alone', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    seedSearch()
    queryClient.setQueryData(queryKeys.tags.search('rm'), ['RMC'])
    queryClient.setQueryData(['unrelated'], 1)
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues()))
    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.finish())
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('success'))

    expect(queryClient.getQueryState(queryKeys.documents.search(firstPageRequest))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(queryKeys.tags.search('rm'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(['unrelated'])?.isInvalidated).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('Document uploaded', { description: 'a.pdf' })
  })

  it('rolls the cached results back exactly when the upload fails, and keeps it for retry', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const before = seedSearch()
    const { result } = renderHook(useBoth, { wrapper })
    const values = makeValues()

    act(() => void result.current.upload(values))
    await waitFor(() => expect(searchData()?.rows[0]?.pending).toBe(true))
    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.failNetwork())
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('error'))

    expect(searchData()).toEqual(before) // restored, pending row gone
    expect(result.current.uploads[0]?.values).toBe(values) // kept for "Retry" / "Edit again"
    expect(toast.error).toHaveBeenCalledWith(
      'Upload failed: a.pdf',
      expect.objectContaining({ description: expect.stringContaining('The server is not accepting requests') }),
    )

    // The file is free again: retrying works.
    let retried: string | null = null
    act(() => {
      retried = result.current.upload(values)
    })
    expect(retried).toEqual(expect.any(String))
  })

  it('rolls back a business rejection the same way', async () => {
    apiClient.defaults.adapter = async (config) => ({
      data: { status: false, message: 'Rejected' },
      status: 200,
      statusText: '',
      headers: {},
      config,
    })
    const before = seedSearch()
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues()))
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('error'))

    expect(searchData()).toEqual(before)
    const failure = result.current.uploads[0]?.error
    expect(failure instanceof Error && failure.message).toBe('Rejected')
  })

  it('optimistically offers new tags and takes them back on failure', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const suggestions = ['RMC']
    queryClient.setQueryData(queryKeys.tags.search('rm'), suggestions)
    queryClient.setQueryData(queryKeys.tags.search('zz'), ['ZZTop']) // no match: untouched
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues({ tags: ['RMC', 'RMX', 'Other'] })))
    await waitFor(() => expect(queryClient.getQueryData(queryKeys.tags.search('rm'))).toEqual(['RMX', 'RMC']))
    expect(queryClient.getQueryData(queryKeys.tags.search('zz'))).toEqual(['ZZTop'])

    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.failNetwork())
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('error'))
    expect(queryClient.getQueryData(queryKeys.tags.search('rm'))).toEqual(suggestions)
  })

  it('a cancelled upload is rolled back and reported as cancelled, not as a failure', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const before = seedSearch()
    const { result } = renderHook(useBoth, { wrapper })

    let id: string | null = null
    act(() => {
      id = result.current.upload(makeValues())
    })
    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => result.current.cancel(id as unknown as string))
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('error'))

    expect(result.current.uploads[0]?.cancelled).toBe(true)
    expect(searchData()).toEqual(before)
    expect(toast.info).toHaveBeenCalledWith('Upload cancelled', { description: 'a.pdf' })
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('only takes out its own row when another optimistic upload changed the same page', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    seedSearch()
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues({ file: newFile('a.pdf') })))
    await waitFor(() => expect(searchData()?.rows[0]?.fileName).toBe('a.pdf'))
    act(() => void result.current.upload(makeValues({ file: newFile('b.pdf') })))
    await waitFor(() => expect(searchData()?.rows[0]?.fileName).toBe('b.pdf'))
    await waitFor(() => expect(transport.calls()).toBe(2))

    act(() => transport.failNetwork(0)) // a.pdf fails, b.pdf is still uploading
    await waitFor(() => expect(result.current.uploads.some((u) => u.status === 'error')).toBe(true))

    expect(searchData()?.rows.map((r) => r.fileName)).toEqual(['b.pdf', 'old.pdf'])
    expect(searchData()?.total).toBe(2)
  })

  it('dismisses a finished upload from the list, but never a running one', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const { result } = renderHook(useBoth, { wrapper })

    act(() => void result.current.upload(makeValues()))
    await waitFor(() => expect(result.current.uploads).toHaveLength(1))
    act(() => result.current.dismiss(result.current.uploads[0]!.mutationId))
    expect(result.current.uploads).toHaveLength(1) // still pending

    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.finish())
    await waitFor(() => expect(result.current.uploads[0]?.status).toBe('success'))
    act(() => result.current.dismiss(result.current.uploads[0]!.mutationId))
    await waitFor(() => expect(result.current.uploads).toHaveLength(0))
  })
})
