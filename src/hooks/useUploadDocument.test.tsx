import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { AxiosError, type AxiosAdapter } from 'axios'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { queryClient } from '@/lib/queryClient'
import { queryKeys } from '@/lib/queryKeys'
import type { UploadFormValues } from '@/schemas/upload'
import { apiClient } from '@/services/apiClient'
import { saveSession } from '@/services/sessionPersistence'
import { useUploadDocument } from './useUploadDocument'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

const original = apiClient.defaults.adapter

const values: UploadFormValues = {
  documentDate: new Date(2024, 1, 12),
  majorHead: 'Professional',
  minorHead: 'Accounts',
  tags: ['RMC'],
  remarks: '',
  file: new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' }),
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
}

/** A transport whose upload only finishes when `finish()` is called. */
function controllableAdapter() {
  let calls = 0
  let finish: () => void = () => {}
  const adapter: AxiosAdapter = (config) =>
    new Promise((resolve, reject) => {
      calls += 1
      finish = () => resolve({ data: { status: true }, status: 200, statusText: '', headers: {}, config })
      config.signal?.addEventListener?.('abort', () =>
        reject(Object.assign(new AxiosError('canceled', AxiosError.ERR_CANCELED, config), { __CANCEL__: true })),
      )
    })
  return { adapter, calls: () => calls, finish: () => finish() }
}

beforeEach(() => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
  queryClient.clear()
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('useUploadDocument', () => {
  it('ignores duplicate submissions made before React re-renders (regression: double-click)', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const { result } = renderHook(() => useUploadDocument(), { wrapper })

    let accepted: boolean[] = []
    act(() => {
      // Same tick, same stale closure: exactly what rapid clicks produce.
      accepted = [result.current.upload(values), result.current.upload(values), result.current.upload(values)]
    })
    expect(accepted).toEqual([true, false, false])

    await waitFor(() => expect(transport.calls()).toBe(1))
    expect(result.current.isPending).toBe(true)

    act(() => transport.finish())
    await waitFor(() => expect(result.current.isPending).toBe(false))
    expect(transport.calls()).toBe(1)
    expect(result.current.isSuccess).toBe(true)
  })

  it('allows another upload once the first has finished', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const { result } = renderHook(() => useUploadDocument(), { wrapper })

    act(() => void result.current.upload(values))
    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.finish())
    await waitFor(() => expect(result.current.isPending).toBe(false))

    let second = false
    act(() => {
      second = result.current.upload(values)
    })
    expect(second).toBe(true)
    await waitFor(() => expect(transport.calls()).toBe(2))
    act(() => transport.finish())
    await waitFor(() => expect(result.current.isPending).toBe(false))
  })

  it('invalidates the documents and tags caches after a successful upload', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    queryClient.setQueryData(queryKeys.documents.all, ['stale'])
    queryClient.setQueryData(queryKeys.tags.search('rm'), ['RMC'])
    queryClient.setQueryData(['unrelated'], 1)
    const { result } = renderHook(() => useUploadDocument(), { wrapper })

    act(() => void result.current.upload(values))
    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => transport.finish())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(queryClient.getQueryState(queryKeys.documents.all)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(queryKeys.tags.search('rm'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(['unrelated'])?.isInvalidated).toBe(false)
  })

  it('surfaces a server rejection and does not invalidate caches', async () => {
    apiClient.defaults.adapter = async (config) => ({
      data: { status: false, message: 'Rejected' },
      status: 200,
      statusText: '',
      headers: {},
      config,
    })
    queryClient.setQueryData(queryKeys.documents.all, ['kept'])
    const { result } = renderHook(() => useUploadDocument(), { wrapper })

    act(() => void result.current.upload(values))
    await waitFor(() => expect(result.current.error).not.toBeNull())

    expect(result.current.error?.message).toBe('Rejected')
    expect(queryClient.getQueryState(queryKeys.documents.all)?.isInvalidated).toBe(false)
  })

  it('can be cancelled without showing an error, and is usable again afterwards', async () => {
    const transport = controllableAdapter()
    apiClient.defaults.adapter = transport.adapter
    const { result } = renderHook(() => useUploadDocument(), { wrapper })

    act(() => void result.current.upload(values))
    await waitFor(() => expect(transport.calls()).toBe(1))
    act(() => result.current.cancel())
    await waitFor(() => expect(result.current.isPending).toBe(false))

    expect(result.current.error).toBeNull()
    let again = false
    act(() => {
      again = result.current.upload(values)
    })
    expect(again).toBe(true)
  })
})
