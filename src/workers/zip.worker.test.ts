import { unzipSync } from 'fflate'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoSpecFor } from '@/demo/demoFiles'
import type { ZipInput, ZipWorkerEvent } from './zipProtocol'

/**
 * Drives the REAL worker module (`zip.worker.ts`) through its message
 * interface, with `postMessage` captured. jsdom is not a worker (it has a
 * `document`), which is why `inWorker` is false here and true in a browser; the
 * Chrome check covers that.
 */
const posted: ZipWorkerEvent[] = []
let handler: ((event: { data: unknown }) => Promise<void>) | null = null

beforeAll(async () => {
  vi.spyOn(window, 'postMessage').mockImplementation(((message: ZipWorkerEvent) => {
    posted.push(message)
  }) as typeof window.postMessage)
  await import('./zip.worker')
  handler = window.onmessage as unknown as typeof handler
})
beforeEach(() => {
  posted.length = 0
})
afterEach(() => {
  vi.unstubAllGlobals()
})

/** A fresh worker instance per job: re-import the module with a clean registry. */
async function freshWorker() {
  vi.resetModules()
  await import('./zip.worker')
  return window.onmessage as unknown as NonNullable<typeof handler>
}

const demoInput = (key: string): ZipInput => ({
  name: `Demo ${key}`,
  source: { kind: 'demo', spec: demoSpecFor({ key, fileName: `Doc ${key}`, tags: ['x'] }) },
})
const lastEvent = () => posted[posted.length - 1]

describe('zip.worker', () => {
  it('builds a real, readable ZIP from the inputs and reports progress', async () => {
    const run = await freshWorker()
    await run({ data: { type: 'start', inputs: [demoInput('a'), demoInput('b'), demoInput('c')] } })

    const done = lastEvent()
    if (done?.type !== 'done') throw new Error(`expected done, got ${JSON.stringify(done)}`)
    expect(done.added).toBe(3)
    expect(done.failed).toEqual([])
    expect(posted.some((event) => event.type === 'progress')).toBe(true)

    const bytes = new Uint8Array(await done.blob.arrayBuffer())
    const entries = unzipSync(bytes)
    expect(Object.keys(entries)).toHaveLength(3)
    expect(Object.values(entries).every((entry) => entry.length > 0)).toBe(true)
  })

  it('reports an empty job as an error, not as an empty ZIP', async () => {
    const run = await freshWorker()
    await run({ data: { type: 'start', inputs: [] } })
    expect(lastEvent()).toMatchObject({ type: 'error', code: 'empty' })
  })

  it('skips files that cannot be fetched, lists them, and still zips the rest', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.endsWith('/missing')
          ? new Response('nope', { status: 404 })
          : new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]), { status: 200 }),
      ),
    )
    const run = await freshWorker()
    await run({
      data: {
        type: 'start',
        inputs: [
          { name: 'ok.pdf', source: { kind: 'url', url: 'https://files.example.com/ok' } },
          { name: 'gone.pdf', source: { kind: 'url', url: 'https://files.example.com/missing' } },
        ],
      },
    })
    const done = lastEvent()
    if (done?.type !== 'done') throw new Error('expected done')
    expect(done.added).toBe(1)
    expect(done.failed).toEqual([{ name: 'gone.pdf', reason: expect.stringContaining('not found') }])
  })

  it('fetches without credentials', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const run = await freshWorker()
    await run({
      data: { type: 'start', inputs: [{ name: 'a.bin', source: { kind: 'url', url: 'https://files.example.com/a' } }] },
    })
    expect(fetchMock).toHaveBeenCalledWith('https://files.example.com/a', expect.objectContaining({ credentials: 'omit' }))
  })

  it('refuses to fetch anything but http(s) even if it was handed one (defence in depth)', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const run = await freshWorker()
    await run({
      data: {
        type: 'start',
        inputs: [
          { name: 'x', source: { kind: 'url', url: 'javascript:alert(1)' } },
          { name: 'y', source: { kind: 'url', url: 'file:///etc/passwd' } },
        ],
      },
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(lastEvent()).toMatchObject({ type: 'error', code: 'empty' })
    expect((lastEvent() as { failed: unknown[] }).failed).toHaveLength(2)
  })

  it('treats a network failure as a per-file failure, not a crash', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    const run = await freshWorker()
    await run({
      data: { type: 'start', inputs: [{ name: 'a.pdf', source: { kind: 'url', url: 'https://files.example.com/a' } }] },
    })
    const event = lastEvent()
    expect(event).toMatchObject({ type: 'error', code: 'empty' })
    expect((event as { failed: { reason: string }[] }).failed[0]?.reason).toMatch(/could not be reached/i)
  })

  it('stops with "too-large" past the size limit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(10), { status: 200 })))
    vi.doMock('./zipProtocol', async (importOriginal) => ({
      ...(await importOriginal<typeof import('./zipProtocol')>()),
      MAX_ZIP_BYTES: 5,
    }))
    const run = await freshWorker()
    await run({
      data: { type: 'start', inputs: [{ name: 'a.bin', source: { kind: 'url', url: 'https://files.example.com/a' } }] },
    })
    vi.doUnmock('./zipProtocol')
    expect(lastEvent()).toMatchObject({ type: 'error', code: 'too-large' })
  })

  it('ignores unknown messages and a second start on the same worker', async () => {
    const run = await freshWorker()
    await run({ data: { type: 'nonsense' } })
    await run({ data: undefined })
    expect(posted).toEqual([])

    await run({ data: { type: 'start', inputs: [demoInput('a')] } })
    const count = posted.length
    await run({ data: { type: 'start', inputs: [demoInput('b')] } })
    expect(posted).toHaveLength(count) // no second job on the same worker
  })
})

void handler
