import { beforeEach, describe, expect, it } from 'vitest'
import {
  SESSION_STORAGE_KEY,
  clearSession,
  getStoredToken,
  loadSession,
  saveSession,
} from './sessionPersistence'

describe('sessionPersistence', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips a session', () => {
    saveSession({ token: 't-1', mobileNumber: '9000000000' })
    expect(loadSession()).toEqual({ token: 't-1', mobileNumber: '9000000000' })
    expect(getStoredToken()).toBe('t-1')
  })

  it('round-trips the server user_id and user_name', () => {
    const session = { token: 't-1', mobileNumber: '9000000000', userId: 'nitin', userName: 'Nitin' }
    saveSession(session)
    expect(loadSession()).toEqual(session)
  })

  it('still loads a session saved before user_id was kept', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: 'old', mobileNumber: '9000000000' }))
    expect(loadSession()).toEqual({ token: 'old', mobileNumber: '9000000000' })
  })

  it('returns null when nothing is stored', () => {
    expect(loadSession()).toBeNull()
    expect(getStoredToken()).toBeNull()
  })

  it('treats corrupt JSON as signed out', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, '{not json')
    expect(loadSession()).toBeNull()
  })

  it('discards stored data that does not match the schema', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: '', mobileNumber: 'x' }))
    expect(loadSession()).toBeNull()
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('clears the session', () => {
    saveSession({ token: 't', mobileNumber: 'm' })
    clearSession()
    expect(loadSession()).toBeNull()
  })
})
