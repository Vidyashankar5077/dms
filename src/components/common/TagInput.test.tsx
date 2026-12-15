import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { TagInput, type TagInputProps } from './TagInput'

function Harness(props: Partial<TagInputProps> & { initial?: string[] }) {
  const { initial = [], ...rest } = props
  const [tags, setTags] = useState<string[]>(initial)
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <TagInput value={tags} onChange={setTags} {...rest} />
      <output data-testid="tags">{JSON.stringify(tags)}</output>
      <button type="button">outside</button>
    </form>
  )
}

const tags = () => JSON.parse(screen.getByTestId('tags').textContent ?? '[]') as string[]

describe('TagInput', () => {
  it('creates tags with Enter and with comma, trimming and de-duplicating case-insensitively', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByRole('combobox')

    await user.type(input, '  RMC {Enter}')
    await user.type(input, '2024,')
    await user.type(input, 'rmc{Enter}')
    expect(tags()).toEqual(['RMC', '2024'])
  })

  it('removes the last tag with Backspace on an empty field, and any tag with its button', async () => {
    const user = userEvent.setup()
    render(<Harness initial={['a', 'b', 'c']} />)
    const input = screen.getByRole('combobox')

    await user.click(input)
    await user.keyboard('{Backspace}')
    expect(tags()).toEqual(['a', 'b'])

    await user.click(screen.getByRole('button', { name: 'Remove tag a' }))
    expect(tags()).toEqual(['b'])
  })

  it('does not submit the surrounding form when pressing Enter', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <TagInput value={[]} onChange={() => {}} />
      </form>,
    )
    await user.type(screen.getByRole('combobox'), 'x{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('commits typed text when focus leaves the field', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('combobox'), 'pending')
    await user.click(screen.getByRole('button', { name: 'outside' }))
    expect(tags()).toEqual(['pending'])
  })

  it('rejects tags that are too long and caps the tag count, with a message', async () => {
    const user = userEvent.setup()
    render(<Harness maxTagLength={5} maxTags={2} />)
    const input = screen.getByRole('combobox')

    await user.type(input, 'toolongtag{Enter}')
    expect(tags()).toEqual([])
    expect(screen.getByRole('alert').textContent).toMatch(/at most 5 characters/)

    await user.clear(input)
    await user.type(input, 'a{Enter}b{Enter}c{Enter}')
    expect(tags()).toEqual(['a', 'b'])
    expect(screen.getByRole('alert').textContent).toMatch(/up to 2 tags/)
  })

  describe('suggestions', () => {
    const suggestions = ['Accounts', 'Audit', 'Archive']

    it('reports typing via onQueryChange and lists suggestions plus a create option', async () => {
      const user = userEvent.setup()
      const onQueryChange = vi.fn()
      render(<Harness suggestions={suggestions} onQueryChange={onQueryChange} />)

      await user.type(screen.getByRole('combobox'), 'a')
      expect(onQueryChange).toHaveBeenLastCalledWith('a')

      const options = screen.getAllByRole('option').map((o) => o.textContent)
      expect(options).toEqual(['Accounts', 'Audit', 'Archive', 'Create new tag “a”'])
    })

    it('selects an existing suggestion by click and does not also create the typed text', async () => {
      const user = userEvent.setup()
      render(<Harness suggestions={suggestions} />)

      await user.type(screen.getByRole('combobox'), 'ac')
      await user.click(screen.getByRole('option', { name: 'Accounts' }))
      expect(tags()).toEqual(['Accounts'])
    })

    it('navigates with the arrow keys and selects with Enter', async () => {
      const user = userEvent.setup()
      render(<Harness suggestions={suggestions} />)
      const input = screen.getByRole('combobox')

      await user.type(input, 'a')
      await user.keyboard('{ArrowDown}{ArrowDown}')
      expect(input.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[1]?.id)
      await user.keyboard('{Enter}')
      expect(tags()).toEqual(['Audit'])
    })

    it('hides suggestions that are already selected and offers no duplicate create option', async () => {
      const user = userEvent.setup()
      render(<Harness suggestions={suggestions} initial={['Audit']} />)

      await user.type(screen.getByRole('combobox'), 'audit')
      expect(screen.queryByRole('option', { name: 'Audit' })).toBeNull()
      expect(screen.queryByRole('option', { name: /Create new tag/ })).toBeNull()
    })

    it('does not offer to create a tag that exactly matches an existing suggestion', async () => {
      const user = userEvent.setup()
      render(<Harness suggestions={suggestions} />)
      await user.type(screen.getByRole('combobox'), 'audit')
      expect(screen.queryByRole('option', { name: /Create new tag/ })).toBeNull()
    })

    it('closes the list with Escape', async () => {
      const user = userEvent.setup()
      render(<Harness suggestions={suggestions} />)
      await user.type(screen.getByRole('combobox'), 'a')
      expect(screen.getByRole('listbox')).toBeTruthy()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).toBeNull()
    })

    it('shows loading and unavailable states without blocking new tags', async () => {
      const user = userEvent.setup()
      const { rerender } = render(<TagInput value={[]} onChange={() => {}} isLoadingSuggestions />)
      await user.type(screen.getByRole('combobox'), 'x')
      expect(screen.getByRole('status').textContent).toMatch(/Searching existing tags/)

      rerender(<TagInput value={[]} onChange={() => {}} suggestionsUnavailable />)
      expect(screen.getByRole('status').textContent).toMatch(/unavailable/i)
      expect(screen.getByRole('option', { name: /Create new tag/ })).toBeTruthy()
    })
  })
})
