import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResult } from '@/services/ocrClient'
import { TagSuggestionsPanel } from './TagSuggestionsPanel'

// A plain delegate (not vi.fn): vitest reports rejected promises returned by mocks as unhandled.
const { impl, calls, AnalysisError } = vi.hoisted(() => {
  class AnalysisError extends Error {
    kind: string
    constructor(kind: string, message: string) {
      super(message)
      this.kind = kind
    }
  }
  const impl: { fn: (file: File, opts: { signal?: AbortSignal; onProgress?: (p: { fraction: number; label: string }) => void }) => Promise<unknown> } = {
    fn: async () => undefined,
  }
  const calls: File[] = []
  return { impl, calls, AnalysisError }
})
vi.mock('@/services/ocrClient', () => ({
  AnalysisError,
  analyzeFile: (file: File, opts: never) => {
    calls.push(file)
    return impl.fn(file, opts)
  },
}))

const INVOICE_TEXT = 'TAX INVOICE\nAcme Supplies\nBill To: Globex Corporation\nInvoice number 4821\nTotal amount payable 4800 including GST'
const done = (text = INVOICE_TEXT, method: AnalysisResult['method'] = 'image-ocr'): AnalysisResult => ({ text, method, pagesRead: 1, pagesTotal: 1 })

const file = new File(['x'], 'scan.png', { type: 'image/png' })

function setup(props: Partial<React.ComponentProps<typeof TagSuggestionsPanel>> = {}) {
  const onAccept = vi.fn()
  const view = render(<TagSuggestionsPanel file={file} tags={[]} maxTags={20} maxTagLength={50} onAccept={onAccept} {...props} />)
  return { onAccept, user: userEvent.setup(), ...view }
}
const run = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /suggest tags/i }))

beforeEach(() => {
  calls.length = 0
  impl.fn = async () => done()
})

describe('TagSuggestionsPanel', () => {
  it('does nothing until asked, and explains the privacy and download cost', () => {
    const { onAccept } = setup()
    expect(calls).toHaveLength(0)
    expect(onAccept).not.toHaveBeenCalled()
    expect(screen.getByText(/never leaves your device/i)).toBeTruthy()
  })

  it('shows suggestions but adds nothing until the user accepts one', async () => {
    const { onAccept, user } = setup()
    await run(user)
    expect(await screen.findByRole('button', { name: 'Add tag invoice' })).toBeTruthy()
    expect(onAccept).not.toHaveBeenCalled() // suggestions alone never touch the form

    await user.click(screen.getByRole('button', { name: 'Add tag invoice' }))
    expect(onAccept).toHaveBeenCalledTimes(1)
    expect(onAccept).toHaveBeenCalledWith(['invoice'])
  })

  it('removes a dismissed suggestion without adding it', async () => {
    const { onAccept, user } = setup()
    await run(user)
    await user.click(await screen.findByRole('button', { name: 'Dismiss tag invoice' }))
    expect(screen.queryByRole('button', { name: 'Add tag invoice' })).toBeNull()
    expect(onAccept).not.toHaveBeenCalled()
  })

  it('does not re-suggest a tag that is already on the form', async () => {
    setup({ tags: ['Invoice'] })
    const user = userEvent.setup()
    await run(user)
    await screen.findByRole('list', { name: /suggested tags/i })
    expect(screen.queryByRole('button', { name: 'Add tag invoice' })).toBeNull()
  })

  it('"Add all" adds every visible suggestion at once, "Dismiss all" adds none', async () => {
    const { onAccept, user } = setup()
    await run(user)
    await user.click(await screen.findByRole('button', { name: /^add all/i }))
    expect(onAccept).toHaveBeenCalledTimes(1)
    expect(onAccept.mock.calls[0]![0]).toContain('invoice')

    await user.click(screen.getByRole('button', { name: /dismiss all/i }))
    expect(onAccept).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/no more suggestions/i)).toBeTruthy()
  })

  it('stops adding when the tag limit is reached', async () => {
    const { onAccept, user } = setup({ tags: ['a', 'b'], maxTags: 2 })
    await run(user)
    const add = (await screen.findByRole('button', { name: 'Add tag invoice' })) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    expect((screen.getByRole('button', { name: /^add all/i }) as HTMLButtonElement).disabled).toBe(true)
    expect(onAccept).not.toHaveBeenCalled()
  })

  it('shows progress while running and Cancel returns to the start without suggestions', async () => {
    let seenSignal: AbortSignal | undefined
    impl.fn = (_f, opts) => {
      seenSignal = opts.signal
      opts.onProgress?.({ fraction: 0.4, label: 'Reading the text…' })
      return new Promise(() => undefined)
    }
    const { user } = setup()
    await run(user)
    expect(await screen.findByText('Reading the text…')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: /analysis progress/i })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^cancel$/i }))
    expect(seenSignal?.aborted).toBe(true)
    expect(await screen.findByRole('button', { name: /suggest tags/i })).toBeTruthy()
  })

  it('shows an error with a retry for engine failures, and recovers', async () => {
    impl.fn = async () => {
      throw new AnalysisError('engine', 'The text recognition engine could not be started.')
    }
    const { user } = setup()
    await run(user)
    expect(await screen.findByText(/engine could not be started/i)).toBeTruthy()
    impl.fn = async () => done()
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('button', { name: 'Add tag invoice' })).toBeTruthy()
  })

  it('offers no retry for a file that can never be analysed', async () => {
    impl.fn = async () => {
      throw new AnalysisError('too-large', 'This file is too large to analyse here.')
    }
    const { user } = setup()
    await run(user)
    expect(await screen.findByText(/too large/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
  })

  it('shows an empty state when the file has no readable text', async () => {
    impl.fn = async () => done('~~ ## 12')
    const { user } = setup()
    await run(user)
    expect(await screen.findByText(/no readable text found/i)).toBeTruthy()
  })

  it('lets the user read the recognised text, and says how it was obtained', async () => {
    impl.fn = async () => done(INVOICE_TEXT, 'pdf-ocr')
    const { user } = setup()
    await run(user)
    await screen.findByRole('button', { name: 'Add tag invoice' })
    expect(screen.getByText(/scan, so its pages were recognised/i)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /show recognised text/i }))
    expect(screen.getByText(/Acme Supplies/)).toBeTruthy()
  })

  it('starts over when a different file is chosen', async () => {
    const { user, rerender, onAccept } = setup()
    await run(user)
    await screen.findByRole('button', { name: 'Add tag invoice' })
    rerender(
      <TagSuggestionsPanel file={new File(['y'], 'other.png', { type: 'image/png' })} tags={[]} maxTags={20} maxTagLength={50} onAccept={onAccept} />,
    )
    await waitFor(() => expect(screen.getByRole('button', { name: /suggest tags/i })).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Add tag invoice' })).toBeNull()
  })
})
