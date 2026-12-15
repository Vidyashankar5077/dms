import { format } from 'date-fns'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NOW = new Date(2026, 11, 15, 12)

const okBody = (filters: Record<string, unknown>) =>
  new Response(JSON.stringify({ filters: { majorHead: null, minorHead: null, tags: [], fromDate: null, toDate: null, text: null, ...filters } }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

async function load(llm: boolean) {
  vi.resetModules()
  vi.stubEnv('VITE_NL_SEARCH_LLM', llm ? 'true' : 'false')
  return import('./naturalSearchService')
}

const day = (d?: Date) => (d ? format(d, 'yyyy-MM-dd') : undefined)

describe('interpretQuery', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
    localStorage.setItem('dms.session', JSON.stringify({ token: 'session-token', mobileNumber: '9000000000' }))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    localStorage.clear()
  })

  it('uses the built-in parser and never calls the network when AI is off', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { interpretQuery } = await load(false)
    const r = await interpretQuery('HR files last week', { now: NOW, useAi: true })
    expect(r.source).toBe('local')
    expect(r.filters.minorHead).toBe('HR')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not use AI unless the user turned it on, even when the deployment offers it', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { interpretQuery } = await load(true)
    await interpretQuery('HR files', { now: NOW, useAi: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the sentence, today and the offered heads, with the session token and no LLM key', async () => {
    const fetchMock = vi.fn(async () => okBody({ majorHead: 'Professional', minorHead: 'HR', fromDate: '2026-12-07', toDate: '2026-12-13' }))
    vi.stubGlobal('fetch', fetchMock)
    const { interpretQuery } = await load(true)
    const r = await interpretQuery('Find HR files uploaded last week', { now: NOW, useAi: true })

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][]
    const [url, init] = calls[0]!
    expect(url).toBe('/api/nl-search')
    expect((init.headers as Record<string, string>).token).toBe('session-token')
    expect(JSON.stringify(init.headers).toLowerCase()).not.toContain('authorization')
    const sent = JSON.parse(init.body as string)
    expect(sent.query).toBe('Find HR files uploaded last week')
    expect(sent.today).toBe('2026-12-15')
    expect(sent.heads.Professional).toContain('HR')

    expect(r.source).toBe('ai')
    expect(r.filters.majorHead).toBe('Professional')
    expect(r.filters.minorHead).toBe('HR')
    expect(day(r.filters.fromDate)).toBe('2026-12-07')
    expect(day(r.filters.toDate)).toBe('2026-12-13')
    expect(r.notes.join(' ')).toMatch(/AI model/)
  })

  it('re-validates the answer: an unknown department is dropped', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => okBody({ majorHead: 'Professional', minorHead: 'Payroll', tags: ['a'] })))
    const { interpretQuery } = await load(true)
    const r = await interpretQuery('payroll', { now: NOW, useAi: true })
    expect(r.filters.minorHead).toBe('')
    expect(r.filters.tags).toEqual(['a'])
  })

  it('falls back to the built-in parser when the AI answer has nothing usable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => okBody({ minorHead: 'Payroll' })))
    const { interpretQuery } = await load(true)
    const r = await interpretQuery('HR files', { now: NOW, useAi: true })
    expect(r.source).toBe('local')
    expect(r.filters.minorHead).toBe('HR')
    expect(r.notes[0]).toMatch(/no usable filters/)
  })

  it('re-validates the answer: impossible dates are dropped', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => okBody({ fromDate: '2026-02-31' })))
    const { interpretQuery } = await load(true)
    const r = await interpretQuery('x', { now: NOW, useAi: true })
    expect(r.filters.fromDate).toBeUndefined()
  })

  it.each([
    ['the function is missing (404)', () => new Response('Not found', { status: 404 }), /could not be reached/],
    ['the SPA fallback answers with HTML', () => new Response('<!doctype html>', { status: 200 }), /could not be reached/],
    ['no key is configured (503)', () => new Response(JSON.stringify({ error: 'not-configured' }), { status: 503 }), /not configured/],
    ['the limit is hit (429)', () => new Response('{}', { status: 429 }), /busy/],
    ['the function fails (502)', () => new Response('{}', { status: 502 }), /unusable/],
  ])('falls back to the built-in parser when %s', async (_name, response, reason) => {
    vi.stubGlobal('fetch', vi.fn(async () => response()))
    const { interpretQuery } = await load(true)
    const r = await interpretQuery('HR files', { now: NOW, useAi: true })
    expect(r.source).toBe('local')
    expect(r.filters.minorHead).toBe('HR')
    expect(r.notes[0]).toMatch(reason)
  })

  it('falls back when the network itself fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    const { interpretQuery } = await load(true)
    const r = await interpretQuery('HR files', { now: NOW, useAi: true })
    expect(r.source).toBe('local')
    expect(r.notes[0]).toMatch(/could not be reached/)
  })

  it('rethrows when the caller cancelled', async () => {
    const controller = new AbortController()
    vi.stubGlobal('fetch', vi.fn(async () => { controller.abort(); throw new DOMException('Aborted', 'AbortError') }))
    const { interpretQuery } = await load(true)
    await expect(interpretQuery('HR files', { now: NOW, useAi: true, signal: controller.signal })).rejects.toBeDefined()
  })
})

describe('checkAiAvailability', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
  const reply = (status: number, body: unknown) =>
    vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))

  it('is unavailable without any request when the deployment does not offer AI', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { checkAiAvailability } = await load(false)
    expect(await checkAiAvailability()).toEqual({ available: false, reason: 'not-configured' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is available when the server reports a key, using a plain GET with no token or body', async () => {
    const fetchMock = reply(200, { available: true })
    vi.stubGlobal('fetch', fetchMock)
    const { checkAiAvailability } = await load(true)
    expect(await checkAiAvailability()).toEqual({ available: true })
    const [url, init] = (fetchMock.mock.calls as unknown as [string, RequestInit][])[0]!
    expect(url).toBe('/api/nl-search')
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
  })

  it('says "not configured" when the server has no key', async () => {
    vi.stubGlobal('fetch', reply(200, { available: false }))
    const { checkAiAvailability } = await load(true)
    expect(await checkAiAvailability()).toEqual({ available: false, reason: 'not-configured' })
  })

  it.each([
    ['a missing function (404)', () => reply(404, 'nope')],
    ['the SPA fallback HTML', () => reply(200, '<!doctype html><html></html>')],
    ['an unexpected body', () => reply(200, { ok: 1 })],
    ['a network failure', () => vi.fn(async () => Promise.reject(new TypeError('offline')))],
  ])('is unavailable on %s', async (_name, makeFetch) => {
    vi.stubGlobal('fetch', makeFetch())
    const { checkAiAvailability } = await load(true)
    expect(await checkAiAvailability()).toEqual({ available: false, reason: 'unavailable' })
  })
})
