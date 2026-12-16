import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionRejectedBanner } from '@/components/layout/SessionRejectedBanner'
import { useAuth } from '@/hooks/useAuth'
import { SESSION_STORAGE_KEY } from '@/services/sessionPersistence'
import { AuthProvider } from './AuthProvider'

// Capture the 401 handler the provider registers, so a rejected request can be simulated.
const handlers = vi.hoisted(() => ({ unauthorized: null as (() => void) | null }))
vi.mock('@/services/apiClient', () => ({
  setUnauthorizedHandler: (handler: (() => void) | null) => {
    handlers.unauthorized = handler
  },
}))

function Probe() {
  const { isAuthenticated, sessionRejected } = useAuth()
  return (
    <p>
      {isAuthenticated ? 'signed-in' : 'signed-out'} / {sessionRejected ? 'rejected' : 'accepted'}
    </p>
  )
}

function renderWithSession() {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: 'tok-1', mobileNumber: '9000000000' }))
  return render(
    <AuthProvider>
      <Probe />
      <SessionRejectedBanner />
    </AuthProvider>,
  )
}

describe('AuthProvider: a session ends only when the user signs out', () => {
  beforeEach(() => {
    localStorage.clear()
    handlers.unauthorized = null
  })

  it('stays signed in across a reload (session restored from storage)', () => {
    renderWithSession()
    expect(screen.getByText('signed-in / accepted')).toBeTruthy()
  })

  it('keeps the user signed in when the server answers 401, and offers "Sign in again"', () => {
    renderWithSession()
    act(() => handlers.unauthorized?.())

    expect(screen.getByText('signed-in / rejected')).toBeTruthy()
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('The server did not accept your session')
  })

  it('signs out only when the user chooses "Sign in again"', async () => {
    renderWithSession()
    act(() => handlers.unauthorized?.())

    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }))

    expect(screen.getByText('signed-out / accepted')).toBeTruthy()
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ignores a 401 when nobody is signed in', () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    )
    act(() => handlers.unauthorized?.())
    expect(screen.getByText('signed-out / accepted')).toBeTruthy()
  })
})
