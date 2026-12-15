import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Interpretation } from '@/lib/naturalQuery'
import { EMPTY_FILTERS } from '@/utils/searchParams'

// A plain delegate (not vi.fn) for the failure case: vitest tracks every promise a mock returns and reports a rejected one as unhandled.
const { interpretQuery, impl } = vi.hoisted(() => {
  const impl: { fn: (...args: unknown[]) => Promise<unknown> } = { fn: async () => undefined }
  const calls: unknown[][] = []
  const interpretQuery = Object.assign((...args: unknown[]) => { calls.push(args); return impl.fn(...args) }, { calls })
  return { interpretQuery, impl }
})
vi.mock('@/services/naturalSearchService', () => ({ interpretQuery }))

async function load(llm: boolean) {
  vi.resetModules()
  vi.stubEnv('VITE_NL_SEARCH_LLM', llm ? 'true' : 'false')
  const mod = await import('./NaturalLanguageSearch')
  return mod.NaturalLanguageSearch
}

const hr: Interpretation = {
  filters: { ...EMPTY_FILTERS, majorHead: 'Professional', minorHead: 'HR' },
  understood: [
    { kind: 'category', label: 'Category: Professional' },
    { kind: 'department', label: 'Department: HR' },
  ],
  notes: ['Dates are matched against the document date: the API has no upload-date filter.'],
  source: 'local',
}

describe('NaturalLanguageSearch', () => {
  beforeEach(() => { interpretQuery.calls.length = 0; impl.fn = async () => undefined })
  afterEach(() => vi.unstubAllEnvs())

  it('turns a sentence into filters, hands them to the page and shows what was understood', async () => {
    impl.fn = async () => hr
    const onApply = vi.fn()
    const Component = await load(false)
    const user = userEvent.setup()
    render(<Component onApply={onApply} />)

    await user.type(screen.getByRole('textbox', { name: /describe the documents/i }), 'Find HR files uploaded last week')
    await user.click(screen.getByRole('button', { name: /^find$/i }))

    expect(interpretQuery.calls).toContainEqual(['Find HR files uploaded last week', { useAi: false }])
    await waitFor(() => expect(onApply).toHaveBeenCalledWith(hr.filters))
    expect(await screen.findByText('Department: HR')).toBeTruthy()
    expect(screen.getByText(/no upload-date filter/i)).toBeTruthy()
  })

  it('disables the button for an empty sentence', async () => {
    const Component = await load(false)
    render(<Component onApply={vi.fn()} />)
    expect((screen.getByRole('button', { name: /^find$/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows a loading state while the sentence is being interpreted', async () => {
    let resolve!: (v: Interpretation) => void
    impl.fn = () => new Promise<Interpretation>((r) => (resolve = r))
    const Component = await load(false)
    const user = userEvent.setup()
    render(<Component onApply={vi.fn()} />)
    await user.type(screen.getByRole('textbox'), 'HR files')
    await user.click(screen.getByRole('button', { name: /^find$/i }))
    expect(await screen.findByText(/working out the filters/i)).toBeTruthy()
    expect((screen.getByRole('button', { name: /understanding/i }) as HTMLButtonElement).disabled).toBe(true)
    resolve(hr)
    expect(await screen.findByText('Department: HR')).toBeTruthy()
    expect(screen.queryByText(/working out the filters/i)).toBeNull()
  })

  it('shows an empty state and leaves the current results alone when nothing is understood', async () => {
    impl.fn = async () => ({ filters: EMPTY_FILTERS, understood: [], notes: [], source: 'local' })
    const onApply = vi.fn()
    const Component = await load(false)
    const user = userEvent.setup()
    render(<Component onApply={onApply} />)
    await user.type(screen.getByRole('textbox'), 'hello there')
    await user.click(screen.getByRole('button', { name: /^find$/i }))
    expect(await screen.findByText(/no filters found/i)).toBeTruthy()
    expect(onApply).not.toHaveBeenCalled()
  })

  it('shows an error state when interpretation throws', async () => {
    impl.fn = async () => {
      throw new Error('boom')
    }
    const onApply = vi.fn()
    const Component = await load(false)
    const user = userEvent.setup()
    render(<Component onApply={onApply} />)
    await user.type(screen.getByRole('textbox'), 'HR files')
    await user.click(screen.getByRole('button', { name: /^find$/i }))
    expect(await screen.findByText(/could not be processed/i)).toBeTruthy()
    expect(onApply).not.toHaveBeenCalled()
  })

  it('runs an example sentence in one click', async () => {
    impl.fn = async () => hr
    const onApply = vi.fn()
    const Component = await load(false)
    const user = userEvent.setup()
    render(<Component onApply={onApply} />)
    await user.click(screen.getByRole('button', { name: 'Find HR files uploaded last week' }))
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1))
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe('Find HR files uploaded last week')
  })

  it('hides the AI switch when the deployment does not offer AI', async () => {
    const Component = await load(false)
    render(<Component onApply={vi.fn()} />)
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('offers an off-by-default AI switch with a privacy statement, and passes the choice on', async () => {
    impl.fn = async () => ({ ...hr, source: 'ai' })
    const Component = await load(true)
    const user = userEvent.setup()
    render(<Component onApply={vi.fn()} />)
    const toggle = screen.getByRole('switch')
    expect((toggle as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText(/sent to this site.s server function and on to groq/i)).toBeTruthy()
    await user.click(toggle)
    await user.type(screen.getByRole('textbox'), 'HR files')
    await user.click(screen.getByRole('button', { name: /^find$/i }))
    expect(interpretQuery.calls).toContainEqual(['HR files', { useAi: true }])
    expect(await screen.findByText(/understood as \(ai\)/i)).toBeTruthy()
  })
})
