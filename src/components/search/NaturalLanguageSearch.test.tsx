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

// What the server reports about AI mode; each test sets it through `load`.
type AiState = { state: string; reason?: string }
const aiState = vi.hoisted(() => ({ value: { state: 'unavailable', reason: 'not-configured' } as AiState }))
vi.mock('@/hooks/useAiAvailability', () => ({ useAiAvailability: () => aiState.value }))

async function load(
  llm: boolean,
  ai: AiState = llm ? { state: 'ready' } : { state: 'unavailable', reason: 'not-configured' },
) {
  vi.resetModules()
  aiState.value = ai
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
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))

    expect(interpretQuery.calls).toContainEqual(['Find HR files uploaded last week', { useAi: false }])
    await waitFor(() => expect(onApply).toHaveBeenCalledWith(hr.filters))
    expect(await screen.findByText('Department: HR')).toBeTruthy()
    expect(screen.getByText(/no upload-date filter/i)).toBeTruthy()
  })

  it('disables the button for an empty sentence', async () => {
    const Component = await load(false)
    render(<Component onApply={vi.fn()} />)
    expect((screen.getByRole('button', { name: /^ask ai$/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows a loading state while the sentence is being interpreted', async () => {
    let resolve!: (v: Interpretation) => void
    impl.fn = () => new Promise<Interpretation>((r) => (resolve = r))
    const Component = await load(false)
    const user = userEvent.setup()
    render(<Component onApply={vi.fn()} />)
    await user.type(screen.getByRole('textbox'), 'HR files')
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))
    expect(await screen.findByText(/working out the filters/i)).toBeTruthy()
    expect((screen.getByRole('button', { name: /thinking/i }) as HTMLButtonElement).disabled).toBe(true)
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
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))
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
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))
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

  it('says plainly that the AI model is unavailable when the deployment has none', async () => {
    const Component = await load(false)
    render(<Component onApply={vi.fn()} />)
    expect(screen.getByTestId('ai-status').textContent).toBe('AI model unavailable')
    expect(screen.getByTestId('ai-unavailable-note').textContent).toMatch(/not enabled on this deployment/)
    expect(screen.getByTestId('ai-unavailable-note').textContent).toMatch(/Nothing is sent anywhere/)
  })

  it('shows "AI model available" only when the server confirms it can work', async () => {
    const Component = await load(true)
    render(<Component onApply={vi.fn()} />)
    expect(screen.getByTestId('ai-status').textContent).toBe('AI model available')
    expect(screen.queryByTestId('ai-unavailable-note')).toBeNull()
  })

  it('says the key is missing when the deployment offers AI but the server has no key', async () => {
    const Component = await load(true, { state: 'unavailable', reason: 'not-configured' })
    render(<Component onApply={vi.fn()} />)
    expect(screen.getByTestId('ai-status').textContent).toBe('AI model unavailable')
    expect(screen.getByTestId('ai-unavailable-note').textContent).toMatch(/no API key is set/)
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('says the service could not be reached when the status check fails', async () => {
    const Component = await load(true, { state: 'unavailable', reason: 'unavailable' })
    render(<Component onApply={vi.fn()} />)
    expect(screen.getByTestId('ai-unavailable-note').textContent).toMatch(/could not be reached/)
  })

  it('shows a neutral "Checking AI…" while the status is unknown, claiming neither way', async () => {
    const Component = await load(true, { state: 'checking' })
    render(<Component onApply={vi.fn()} />)
    expect(screen.getByTestId('ai-status').textContent).toBe('Checking AI…')
    expect(screen.queryByTestId('ai-unavailable-note')).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('warns when AI mode was requested but fell back to the built-in parser, and still applies the filters', async () => {
    impl.fn = async () => ({ ...hr, aiUnavailableReason: 'the AI service could not be reached', notes: ['AI mode was skipped because the AI service could not be reached; the built-in parser was used instead.'] })
    const onApply = vi.fn()
    const Component = await load(true)
    const user = userEvent.setup()
    render(<Component onApply={onApply} />)
    await user.type(screen.getByRole('textbox'), 'HR files')
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))

    const alert = await screen.findByTestId('ai-fallback')
    expect(alert.textContent).toMatch(/AI search is unavailable right now/)
    expect(alert.textContent).toMatch(/The AI service could not be reached/)
    expect(onApply).toHaveBeenCalledWith(hr.filters)
    // The same sentence is not repeated as a note under the chips.
    expect(screen.getAllByText(/the AI service could not be reached/i)).toHaveLength(1)
  })

  it('offers the three suggested searches', async () => {
    const Component = await load(false)
    render(<Component onApply={vi.fn()} />)
    for (const text of ['Find HR files uploaded last week', 'Finance documents from last month', 'Personal files from John in 2025']) {
      expect(screen.getByRole('button', { name: text })).toBeTruthy()
    }
  })

  it('uses AI by default once available, states what is sent, and lets the user switch it off', async () => {
    impl.fn = async () => ({ ...hr, source: 'ai' })
    const Component = await load(true)
    const user = userEvent.setup()
    render(<Component onApply={vi.fn()} />)
    const toggle = screen.getByRole('switch')
    expect((toggle as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText(/sent to this site.s server function and on to groq/i)).toBeTruthy()
    await user.type(screen.getByRole('textbox'), 'HR files')
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))
    expect(interpretQuery.calls).toContainEqual(['HR files', { useAi: true }])
    expect(await screen.findByText(/understood as \(ai\)/i)).toBeTruthy()

    await user.click(toggle)
    expect((toggle as HTMLInputElement).checked).toBe(false)
    await user.click(screen.getByRole('button', { name: /^ask ai$/i }))
    expect(interpretQuery.calls.at(-1)).toEqual(['HR files', { useAi: false }])
  })
})
