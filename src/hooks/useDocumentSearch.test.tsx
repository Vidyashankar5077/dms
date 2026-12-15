import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { AxiosError, type AxiosAdapter } from 'axios'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { apiClient } from '@/services/apiClient'
import { clearSearchCache, closeSearchCache, countCachedPages, loadSearchPage, saveSearchPage } from '@/services/searchCache'
import { buildSearchRequest } from '@/services/searchRequest'
import { saveSession } from '@/services/sessionPersistence'
import { DEFAULT_SEARCH_STATE } from '@/utils/searchParams'
import { useDocumentSearch } from './useDocumentSearch'

const original = apiClient.defaults.adapter
const OWNER = '9000000000'
const request = buildSearchRequest(DEFAULT_SEARCH_STATE.filters, 1, 10)

type Mode = 'online' | 'network-down' | 'timeout' | 'rejected' | 'server-error' | 'garbage'

/** A switchable fake of the whole network. */
function fakeNetwork(initial: Mode = 'online') {
  const state = { mode: initial, calls: 0, label: 'live' }
  const adapter: AxiosAdapter = async (config) => {
    state.calls += 1
    switch (state.mode) {
      case 'network-down':
        throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
      case 'timeout':
        throw new AxiosError('timeout', AxiosError.ECONNABORTED, config)
      case 'server-error':
        throw new AxiosError('boom', AxiosError.ERR_BAD_RESPONSE, config, undefined, {
          status: 503,
          statusText: '',
          headers: {},
          config,
          data: '',
        })
      case 'rejected':
        return { data: { status: false, message: 'No access' }, status: 200, statusText: '', headers: {}, config }
      case 'garbage':
        return { data: { surprise: true }, status: 200, statusText: '', headers: {}, config }
      default:
        return {
          data: { data: [{ major_head: 'Professional', document_remarks: state.label, tags: [] }], recordsFiltered: 1 },
          status: 200,
          statusText: '',
          headers: {},
          config,
        }
    }
  }
  apiClient.defaults.adapter = adapter
  return state
}

function setup() {
  // The production defaults (staleTime function, networkMode) come from the hook itself.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
  return { client, ...renderHook(() => useDocumentSearch(DEFAULT_SEARCH_STATE), { wrapper }) }
}

/** The hook retries a failing request once (1 s back-off), so an error takes a moment to surface. */
const failed = (result: { current: { isError: boolean } }) =>
  waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 })

const savedRemarks = async () => (await loadSearchPage(OWNER, request))?.page.rows[0]?.remarks

beforeEach(async () => {
  localStorage.clear()
  saveSession({ token: 'tok', mobileNumber: OWNER })
  await clearSearchCache()
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('useDocumentSearch offline fallback', () => {
  it('serves live results and saves them for later', async () => {
    fakeNetwork('online')
    const { result } = setup()

    await waitFor(() => expect(result.current.data?.source).toBe('network'))
    expect(result.current.data?.rows[0]?.remarks).toBe('live')
    await waitFor(async () => expect(await savedRemarks()).toBe('live'))
  })

  it('restores the saved results, marked as such, when the network is down', async () => {
    const net = fakeNetwork('online')
    const first = setup()
    await waitFor(async () => expect(await savedRemarks()).toBe('live'))
    first.unmount()

    net.mode = 'network-down'
    const { result } = setup()
    await waitFor(() => expect(result.current.data?.source).toBe('cache'))

    expect(result.current.data?.rows[0]?.remarks).toBe('live')
    expect(result.current.data?.cachedAt).toEqual(expect.any(Number))
    expect(result.current.isError).toBe(false)
  })

  it('also falls back on a timeout', async () => {
    const net = fakeNetwork('online')
    const first = setup()
    await waitFor(async () => expect(await savedRemarks()).toBe('live'))
    first.unmount()

    net.mode = 'timeout'
    const { result } = setup()
    await waitFor(() => expect(result.current.data?.source).toBe('cache'))
  })

  it('shows the error, not stale data, when nothing was saved for this search', async () => {
    fakeNetwork('network-down')
    const { result } = setup()
    await failed(result)
    expect(result.current.data).toBeUndefined()
  })

  it('does not hide a server refusal, a server error or a bad response behind saved results', async () => {
    const net = fakeNetwork('online')
    const first = setup()
    await waitFor(async () => expect(await savedRemarks()).toBe('live'))
    first.unmount()

    for (const mode of ['rejected', 'server-error', 'garbage'] as const) {
      net.mode = mode
      const { result, unmount } = setup()
      await failed(result)
      expect(result.current.data).toBeUndefined()
      unmount()
    }
  })

  it('does not offer another user\'s saved results', async () => {
    await saveSearchPage('1111111111', request, {
      rows: [{ key: 'row-0', remarks: 'private', tags: [] }],
      total: 1,
      unmappedKeys: [],
      sampleShape: undefined,
    })
    fakeNetwork('network-down')
    const { result } = setup()
    await failed(result)
    expect(result.current.data).toBeUndefined()
  })

  it('replaces the saved copy with live data when the connection returns (online event)', async () => {
    const net = fakeNetwork('online')
    const first = setup()
    await waitFor(async () => expect(await savedRemarks()).toBe('live'))
    first.unmount()

    net.mode = 'network-down'
    const { result } = setup()
    await waitFor(() => expect(result.current.data?.source).toBe('cache'))
    const callsWhileDown = net.calls

    net.mode = 'online'
    net.label = 'fresh'
    // A real drop fires "offline" first; TanStack only refetches on a false → true change.
    act(() => {
      window.dispatchEvent(new Event('offline'))
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(result.current.data?.source).toBe('network'))
    expect(result.current.data?.rows[0]?.remarks).toBe('fresh')
    expect(net.calls).toBeGreaterThan(callsWhileDown)
    await waitFor(async () => expect(await savedRemarks()).toBe('fresh')) // and the saved copy is refreshed
  })

  it('treats saved results as stale immediately, so a manual retry always hits the network', async () => {
    const net = fakeNetwork('online')
    const first = setup()
    await waitFor(async () => expect(await savedRemarks()).toBe('live'))
    first.unmount()

    net.mode = 'network-down'
    const { result } = setup()
    await waitFor(() => expect(result.current.data?.source).toBe('cache'))
    net.mode = 'online'
    net.label = 'after-retry'
    await act(async () => {
      await result.current.refetch()
    })
    await waitFor(() => expect(result.current.data?.source).toBe('network'))
    expect(result.current.data?.rows[0]?.remarks).toBe('after-retry')
  })

  it('keeps working when IndexedDB is unusable', async () => {
    fakeNetwork('online')
    await closeSearchCache() // forget the open connection, so the next use must reopen the database
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true, writable: true })
    const { result } = setup()
    await waitFor(() => expect(result.current.data?.source).toBe('network'))
    expect(await countCachedPages()).toBe(0)
  })
})
