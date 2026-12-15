import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ZipInput, ZipWorkerEvent } from '@/workers/zipProtocol'
import { startZipJob, ZIP_STALL_TIMEOUT_MS, ZipJobError } from './zipClient'

/** A stand-in for a native Worker whose behaviour the test scripts. */
class FakeWorker {
  onmessage: ((event: MessageEvent<ZipWorkerEvent>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  onmessageerror: ((event: MessageEvent) => void) | null = null
  posted: unknown[] = []
  terminated = 0
  postMessage = (message: unknown) => void this.posted.push(message)
  terminate = () => void (this.terminated += 1)
  emit = (data: ZipWorkerEvent) => this.onmessage?.({ data } as MessageEvent<ZipWorkerEvent>)
}

const inputs: ZipInput[] = [
  { name: 'a.pdf', source: { kind: 'url', url: 'https://files.example.com/a.pdf' } },
  { name: 'b.pdf', source: { kind: 'url', url: 'https://files.example.com/b.pdf' } },
]

let worker: FakeWorker
const start = (rawInputs: ZipInput[] = inputs, onProgress = vi.fn(), stallTimeoutMs?: number) =>
  startZipJob(rawInputs, onProgress, { createWorker: () => worker as unknown as Worker, stallTimeoutMs })

const doneEvent = (): ZipWorkerEvent => ({
  type: 'done',
  blob: new Blob(['zip']),
  added: 2,
  failed: [],
  bytes: 3,
  inWorker: true,
})

beforeEach(() => {
  worker = new FakeWorker()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('startZipJob', () => {
  it('hands the validated files to the worker and resolves with its result', async () => {
    const job = start()
    expect(worker.posted).toEqual([{ type: 'start', inputs }])

    worker.emit(doneEvent())
    await expect(job.done).resolves.toMatchObject({ added: 2, inWorker: true })
    expect(worker.terminated).toBe(1) // the worker is released as soon as it is finished
  })

  it('forwards progress to the caller', () => {
    const onProgress = vi.fn()
    start(inputs, onProgress)
    worker.emit({ type: 'progress', completed: 1, total: 2, currentName: 'b.pdf', bytes: 10 })
    expect(onProgress).toHaveBeenCalledWith({ completed: 1, total: 2, currentName: 'b.pdf', bytes: 10 })
  })

  it('turns every kind of worker-reported failure into a typed error that keeps the per-file failures', async () => {
    for (const code of ['empty', 'too-large', 'failed'] as const) {
      worker = new FakeWorker()
      const job = start()
      worker.emit({ type: 'error', code, message: `msg-${code}`, failed: [{ name: 'a.pdf', reason: 'HTTP 404' }] })
      await expect(job.done).rejects.toMatchObject({
        name: 'ZipJobError',
        code,
        message: `msg-${code}`,
        failed: [{ name: 'a.pdf', reason: 'HTTP 404' }],
      })
      expect(worker.terminated).toBe(1)
    }
  })

  it('reports a crashing worker (script error) instead of hanging', async () => {
    const job = start()
    const event = { preventDefault: vi.fn() } as unknown as ErrorEvent
    worker.onerror?.(event)
    await expect(job.done).rejects.toMatchObject({ code: 'failed', message: 'The ZIP worker stopped unexpectedly.' })
    expect(event.preventDefault).toHaveBeenCalled()
    expect(worker.terminated).toBe(1)
  })

  it('reports a result that cannot be deserialised', async () => {
    const job = start()
    worker.onmessageerror?.({} as MessageEvent)
    await expect(job.done).rejects.toBeInstanceOf(ZipJobError)
  })

  it('gives up with a clear message if the worker goes silent', async () => {
    vi.useFakeTimers()
    const job = start(inputs, vi.fn(), 5_000)
    const outcome = job.done.catch((e: unknown) => e)

    vi.advanceTimersByTime(4_999)
    expect(worker.terminated).toBe(0)
    vi.advanceTimersByTime(2)
    expect(await outcome).toMatchObject({ code: 'failed', message: expect.stringContaining('stopped making progress') })
    expect(worker.terminated).toBe(1)
  })

  it('keeps waiting while progress keeps arriving', async () => {
    vi.useFakeTimers()
    const job = start(inputs, vi.fn(), 5_000)
    for (let i = 0; i < 5; i += 1) {
      vi.advanceTimersByTime(4_000)
      worker.emit({ type: 'progress', completed: i, total: 10, currentName: 'x', bytes: i })
    }
    expect(worker.terminated).toBe(0)
    worker.emit(doneEvent())
    await expect(job.done).resolves.toMatchObject({ added: 2 })
  })

  it('has a sensible default stall limit', () => {
    expect(ZIP_STALL_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000)
  })

  it('cancel terminates the worker and rejects with an AbortError', async () => {
    const job = start()
    job.cancel()
    await expect(job.done).rejects.toMatchObject({ name: 'AbortError' })
    expect(worker.terminated).toBe(1)
  })

  it('settles once: a late message after cancel or completion changes nothing', async () => {
    const job = start()
    job.cancel()
    worker.emit(doneEvent()) // arrives after the cancel
    job.cancel() // and a second cancel
    await expect(job.done).rejects.toMatchObject({ name: 'AbortError' })
    expect(worker.terminated).toBe(1)
  })

  it('rejects, without starting a worker, when a file location is not a plain http(s) address', async () => {
    const created = vi.fn(() => worker as unknown as Worker)
    for (const url of ['javascript:alert(1)', 'data:text/plain,hi', 'file:///etc/passwd', 'blob:https://x/1', 'not a url']) {
      const job = startZipJob([{ name: 'x', source: { kind: 'url', url } }], vi.fn(), { createWorker: created })
      await expect(job.done).rejects.toMatchObject({ code: 'failed' })
    }
    expect(created).not.toHaveBeenCalled()
  })

  it('rejects absurd file names and more than 5,000 files', async () => {
    const created = vi.fn(() => worker as unknown as Worker)
    const long = startZipJob(
      [{ name: 'x'.repeat(301), source: { kind: 'url', url: 'https://f.example.com/a' } }],
      vi.fn(),
      { createWorker: created },
    )
    await expect(long.done).rejects.toBeInstanceOf(ZipJobError)
    const many = startZipJob(
      Array.from({ length: 5001 }, (_, i) => ({
        name: `f${i}`,
        source: { kind: 'url' as const, url: 'https://f.example.com/a' },
      })),
      vi.fn(),
      { createWorker: created },
    )
    await expect(many.done).rejects.toBeInstanceOf(ZipJobError)
    expect(created).not.toHaveBeenCalled()
  })

  it('reports an unusable Worker constructor (blocked script, unsupported browser)', async () => {
    const job = startZipJob(inputs, vi.fn(), {
      createWorker: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
    await expect(job.done).rejects.toMatchObject({
      code: 'failed',
      message: 'This browser cannot create ZIP files in the background.',
    })
  })

  it('reports files that cannot be handed to the worker (clone failure)', async () => {
    worker.postMessage = () => {
      throw new DOMException('cannot clone', 'DataCloneError')
    }
    const job = start()
    await expect(job.done).rejects.toMatchObject({ code: 'failed' })
    expect(worker.terminated).toBe(1)
  })
})
