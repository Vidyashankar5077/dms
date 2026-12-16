import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRequestLimiter } from './requestLimiter'

describe('createRequestLimiter', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** Asks `count` times at once and records when each caller was let through. */
  function ask(acquire: ReturnType<typeof createRequestLimiter>, count: number, signal?: AbortSignal) {
    const startedAt: number[] = []
    const origin = Date.now()
    for (let i = 0; i < count; i++) void acquire(signal).then(() => startedAt.push(Date.now() - origin))
    return startedAt
  }

  it('lets at most `max` start within any window and queues the rest', async () => {
    const startedAt = ask(createRequestLimiter(4, 1000), 10)
    await vi.advanceTimersByTimeAsync(5000)
    expect(startedAt).toEqual([0, 0, 0, 0, 1000, 1000, 1000, 1000, 2000, 2000])
  })

  it('does not delay a caller once the window has passed', async () => {
    const acquire = createRequestLimiter(2, 1000)
    ask(acquire, 2)
    await vi.advanceTimersByTimeAsync(1500)
    const startedAt = ask(acquire, 2)
    await vi.advanceTimersByTimeAsync(0)
    expect(startedAt).toEqual([0, 0])
  })

  it('releases an aborted caller at once and gives its place to the next one', async () => {
    const acquire = createRequestLimiter(1, 1000)
    ask(acquire, 1)
    const controller = new AbortController()
    const aborted = ask(acquire, 1, controller.signal)
    controller.abort()
    const next = ask(acquire, 1)
    await vi.advanceTimersByTimeAsync(3000)
    expect(aborted).toEqual([0])
    expect(next).toEqual([1000])
  })

  it('never waits when the limit is infinite', async () => {
    const startedAt = ask(createRequestLimiter(Number.POSITIVE_INFINITY, 1000), 20)
    await vi.advanceTimersByTimeAsync(0)
    expect(startedAt).toHaveLength(20)
  })
})
