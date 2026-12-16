/**
 * Spaces out requests so that no more than `max` of them start within any
 * `windowMs`. Callers over the limit wait their turn, in the order they asked.
 *
 * It only knows about this browser tab: other tabs and other users of the same
 * server limit are not counted.
 */
export interface LimiterSignal {
  readonly aborted?: boolean
  addEventListener?: (type: 'abort', listener: () => void) => void
  removeEventListener?: (type: 'abort', listener: () => void) => void
}

export function createRequestLimiter(max: number, windowMs: number) {
  /** Start times already handed out, oldest first. Some may still be in the future. */
  let slots: number[] = []

  /** Resolves when the caller may send. Resolves early, without using a slot, if `signal` aborts. */
  return function acquire(signal?: LimiterSignal): Promise<void> {
    if (signal?.aborted || !Number.isFinite(max)) return Promise.resolve()

    const now = Date.now()
    slots = slots.filter((at) => at > now - windowMs)
    const blocker = slots[slots.length - max]
    const startAt = blocker === undefined ? now : Math.max(now, blocker + windowMs)
    slots.push(startAt)
    if (startAt === now) return Promise.resolve()

    return new Promise((resolve) => {
      const onAbort = () => {
        clearTimeout(timer)
        const index = slots.lastIndexOf(startAt)
        if (index >= 0) slots.splice(index, 1) // the request is never sent, so it frees its place
        resolve()
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener?.('abort', onAbort)
        resolve()
      }, startAt - now)
      signal?.addEventListener?.('abort', onAbort)
    })
  }
}
