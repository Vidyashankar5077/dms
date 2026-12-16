import { describe, expect, it } from 'vitest'
import { formatApiDate, formatDocumentDate, formatSearchDate, fromUrlDate, toUrlDate } from './date'

describe('date helpers', () => {
  it('formats the upload date as DD-MM-YYYY', () => {
    expect(formatApiDate(new Date(2024, 1, 12))).toBe('12-02-2024')
  })

  it('formats the search filter date as YYYY-MM-DD', () => {
    expect(formatSearchDate(new Date(2024, 1, 2))).toBe('2024-02-02')
  })

  it('round-trips URL dates in local time', () => {
    const date = new Date(2024, 11, 5)
    expect(toUrlDate(date)).toBe('2024-12-05')
    expect(fromUrlDate('2024-12-05')?.getTime()).toBe(date.getTime())
  })

  it('rejects malformed or impossible URL dates', () => {
    for (const bad of [undefined, null, '', 'yesterday', '2024-13-01', '2024-02-31', '12-02-2024', '2024-1-1']) {
      expect(fromUrlDate(bad)).toBeUndefined()
    }
  })

  it('reformats the two recognised response layouts', () => {
    expect(formatDocumentDate('12-02-2024')).toBe('12 Feb 2024')
    expect(formatDocumentDate('2024-02-12')).toBe('12 Feb 2024')
    expect(formatDocumentDate('2024-02-12T10:30:00')).toBe('12 Feb 2024')
  })

  it('shows anything else exactly as received instead of guessing', () => {
    expect(formatDocumentDate('Feb 12th')).toBe('Feb 12th')
    expect(formatDocumentDate('31-02-2024')).toBe('31-02-2024')
    expect(formatDocumentDate('  12/02/2024 ')).toBe('12/02/2024')
  })
})
