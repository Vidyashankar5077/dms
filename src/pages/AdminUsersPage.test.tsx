import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosAdapter } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/services/apiClient'
import AdminUsersPage from './AdminUsersPage'

const { toast } = vi.hoisted(() => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))
vi.mock('sonner', () => ({ toast }))

const original = apiClient.defaults.adapter
const network = vi.fn()

beforeEach(() => {
  network.mockReset()
  toast.info.mockReset()
  // Any request at all would be an invented endpoint: fail loudly.
  apiClient.defaults.adapter = (async (config) => {
    network(config.url)
    throw new Error('no request expected')
  }) as AxiosAdapter
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

const username = () => screen.getByLabelText(/^Username/, { selector: 'input' }) as HTMLInputElement
const password = () => screen.getByLabelText(/^Password/, { selector: 'input' }) as HTMLInputElement

async function createUser(user: ReturnType<typeof userEvent.setup>, name: string, pass = 'Secret123') {
  await user.clear(username())
  await user.type(username(), name)
  await user.clear(password())
  await user.type(password(), pass)
  await user.click(screen.getByRole('button', { name: 'Create User' }))
}

describe('AdminUsersPage', () => {
  it('keeps the frontend-demonstration notice and the page structure', () => {
    render(<AdminUsersPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'User Management' })).toBeTruthy()
    const notice = screen.getByText('Frontend demonstration only').closest('[role="alert"]') as HTMLElement
    expect(notice.textContent).toMatch(/no user-creation or user-listing endpoint/)
    expect(notice.textContent).toMatch(/nothing is sent to a server, saved, or used to sign in/)
    expect(screen.getByText('Add a new application user.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Users' })).toBeTruthy()
    const features = screen.getByRole('region', { name: 'User Management Features' })
    for (const title of ['Role-based Access', 'Secure Access', 'Simple & Fast']) {
      expect(within(features).getByText(title)).toBeTruthy()
    }
    expect(features.textContent).toMatch(/none of them is connected to a server/)
  })

  it('shows no fabricated users: the list starts empty and says why', () => {
    render(<AdminUsersPage />)
    expect(screen.getByText('No users to list')).toBeTruthy()
    expect(screen.getByText(/no endpoint to list users/i)).toBeTruthy()
    expect(screen.queryByText('admin')).toBeNull()
    expect(screen.queryByText('john.doe')).toBeNull()
    expect((screen.getByLabelText('Search users') as HTMLInputElement).disabled).toBe(true)
    // The column headers are still there.
    for (const name of ['Username', 'Created On', 'Status', 'Actions']) {
      expect(screen.getByRole('columnheader', { name })).toBeTruthy()
    }
  })

  it('updates the password guidance as the user types', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    const rules = screen.getByRole('list', { name: 'Password requirements' })
    const state = (text: RegExp) => within(rules).getByText(text).closest('li')?.getAttribute('data-met')

    expect(state(/At least 8 characters/)).toBe('false')
    await user.type(password(), 'abcdefgh')
    expect(state(/At least 8 characters/)).toBe('true')
    expect(state(/Includes a number/)).toBe('false')
    await user.type(password(), '1')
    expect(state(/Includes a number/)).toBe('true')
    expect(state(/uppercase letter/)).toBe('false')
    await user.type(password(), 'X')
    expect(state(/uppercase letter/)).toBe('true')
  })

  it('shows and hides the password', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    expect(password().type).toBe('password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password().type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password().type).toBe('password')
  })

  it('validates on submit and adds nothing when the form is invalid', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    await user.click(screen.getByRole('button', { name: 'Create User' }))
    expect(await screen.findByText('Username must be at least 3 characters')).toBeTruthy()
    expect(screen.getByText('Password must be at least 8 characters')).toBeTruthy()
    expect(screen.getByText('No users to list')).toBeTruthy()
    expect(toast.info).not.toHaveBeenCalled()
  })

  it('rejects a bad username and a password without a number', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    await createUser(user, 'bad name!', 'nodigitshere')
    expect(await screen.findByText('Use letters, numbers, dot, underscore or hyphen only')).toBeTruthy()
    expect(screen.getByText('Password must include a number')).toBeTruthy()
    expect(username().getAttribute('aria-invalid')).toBe('true')
  })

  it('adds a valid user to the preview list only, labelled as such, and clears the form', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    await createUser(user, '  sarah.m  ')

    const row = (await screen.findByText('sarah.m')).closest('tr') as HTMLElement
    expect(within(row).getByText('Preview only')).toBeTruthy()
    // A real created-on time, not a made-up one.
    expect(row.textContent).toMatch(/\d{1,2} \w{3} \d{4}, \d{2}:\d{2} (AM|PM)/)
    expect(screen.queryByText('No users to list')).toBeNull()

    expect(toast.info).toHaveBeenCalledWith('Added to the preview list only', expect.objectContaining({ description: expect.stringMatching(/Nothing was sent to a server/) }))
    expect(username().value).toBe('')
    expect(password().value).toBe('')
    // The password is not kept anywhere on the page.
    expect(document.body.textContent).not.toContain('Secret123')
    expect(network).not.toHaveBeenCalled()
  })

  it('refuses a username that is already in the preview list, ignoring case', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    await createUser(user, 'Sarah.M')
    await screen.findByText('Sarah.M')
    await createUser(user, 'sarah.m')
    expect(await screen.findByText('This username is already in the preview list')).toBeTruthy()
    expect(screen.getAllByText(/sarah\.m/i, { selector: 'td' })).toHaveLength(1)
  })

  it('searches the list, explains an empty result, and clears the search', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    await createUser(user, 'john.doe')
    await createUser(user, 'sarah.m')
    await screen.findByText('sarah.m')

    const search = screen.getByLabelText('Search users')
    await user.type(search, 'JOHN')
    expect(screen.getByText('john.doe')).toBeTruthy()
    expect(screen.queryByText('sarah.m')).toBeNull()

    await user.clear(search)
    await user.type(search, 'zzz')
    expect(screen.getByText('No users match “zzz”')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.getByText('sarah.m')).toBeTruthy()
    expect(screen.getByText('john.doe')).toBeTruthy()
  })

  it('removes a preview row, returning to the empty state, without any request', async () => {
    const user = userEvent.setup()
    render(<AdminUsersPage />)
    await createUser(user, 'tom')
    await user.click(await screen.findByRole('button', { name: 'Remove tom from the preview' }))
    expect(screen.queryByText('tom')).toBeNull()
    expect(screen.getByText('No users to list')).toBeTruthy()
    expect(network).not.toHaveBeenCalled()
  })
})
