import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FileDropzone } from './FileDropzone'

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }))

const pdf = (name = 'a.pdf') => new File(['%PDF-1.7'], name, { type: 'application/pdf' })

const firstFile = (fn: ReturnType<typeof vi.fn>): File => {
  const [call] = fn.mock.calls
  return call?.[0] as File
}

function dropOn(target: Element, files: File[]) {
  fireEvent.drop(target, { dataTransfer: { files, types: ['Files'] } })
}

describe('FileDropzone', () => {
  it('selects a dropped file', () => {
    const onChange = vi.fn()
    render(<FileDropzone value={undefined} onChange={onChange} />)
    dropOn(screen.getByRole('group', { name: 'Document file' }), [pdf()])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(firstFile(onChange).name).toBe('a.pdf')
  })

  it('uses only the first file when several are dropped', () => {
    const onChange = vi.fn()
    render(<FileDropzone value={undefined} onChange={onChange} />)
    dropOn(screen.getByRole('group', { name: 'Document file' }), [pdf('one.pdf'), pdf('two.pdf')])
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(firstFile(onChange).name).toBe('one.pdf')
  })

  it('ignores drops while disabled', () => {
    const onChange = vi.fn()
    render(<FileDropzone value={undefined} onChange={onChange} disabled />)
    dropOn(screen.getByRole('group', { name: 'Document file' }), [pdf()])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('prevents the browser from opening a file dropped on the zone', () => {
    render(<FileDropzone value={undefined} onChange={() => {}} />)
    const zone = screen.getByRole('group', { name: 'Document file' })
    const event = createEvent.drop(zone, { dataTransfer: { files: [pdf()], types: ['Files'] } })
    fireEvent(zone, event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('selects a file through the Browse input', async () => {
    const onChange = vi.fn()
    const { container } = render(<FileDropzone value={undefined} onChange={onChange} />)
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    await userEvent.setup({ applyAccept: false }).upload(input, pdf('picked.pdf'))
    expect(firstFile(onChange).name).toBe('picked.pdf')
  })

  it('opens the file picker once when the empty zone or "Browse Files" is clicked', async () => {
    const { container } = render(<FileDropzone value={undefined} onChange={() => {}} />)
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    const click = vi.spyOn(input, 'click')
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Browse Files' }))
    expect(click).toHaveBeenCalledTimes(1)

    await user.click(screen.getByText('or click to browse'))
    expect(click).toHaveBeenCalledTimes(2)
  })

  it('shows name, size and the upload status of the selected file', () => {
    const { rerender } = render(<FileDropzone value={pdf('report.pdf')} onChange={() => {}} />)
    expect(screen.getByText('report.pdf')).toBeTruthy()
    expect(screen.getByText(/^8 B/)).toBeTruthy()
    expect(screen.getByText('Ready to upload')).toBeTruthy()

    rerender(<FileDropzone value={pdf('report.pdf')} onChange={() => {}} status="checking" />)
    expect(screen.getByText('Checking file…')).toBeTruthy()

    rerender(<FileDropzone value={pdf('report.pdf')} onChange={() => {}} status="invalid" />)
    expect(screen.getByText(/can’t be uploaded/)).toBeTruthy()
  })

  it('does not open the picker from the zone once a file is selected, and Replace does', async () => {
    const { container } = render(<FileDropzone value={pdf('report.pdf')} onChange={() => {}} />)
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    const click = vi.spyOn(input, 'click')
    const user = userEvent.setup()

    await user.click(screen.getByText('report.pdf'))
    expect(click).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Replace file' }))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('shows the selected file and lets it be removed', async () => {
    const onChange = vi.fn()
    render(<FileDropzone value={pdf('report.pdf')} onChange={onChange} />)
    expect(screen.getByText('report.pdf')).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Remove selected file' }))
    expect(onChange).toHaveBeenCalledWith(undefined)
  })
})
