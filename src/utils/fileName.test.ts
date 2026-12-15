import { describe, expect, it } from 'vitest'
import { fileNameFromUrl, sanitizeFileName, uniqueName, withExtension } from './fileName'

describe('file names', () => {
  it('removes path separators, traversal and reserved characters', () => {
    // Separators are replaced, so the result is a single path segment.
    expect(sanitizeFileName('../../etc/passwd')).toBe('_.._etc_passwd')
    expect(sanitizeFileName('..')).toBe('document')
    expect(sanitizeFileName('C:\\temp\\a<b>.pdf')).toBe('C_temp_a_b_.pdf')
    expect(sanitizeFileName('  .hidden.  ')).toBe('hidden')
    expect(sanitizeFileName('a\u0000b\u001fc.txt')).toBe('a_b_c.txt')
  })

  it('falls back to a generic name and bounds the length, keeping the extension', () => {
    expect(sanitizeFileName(undefined)).toBe('document')
    expect(sanitizeFileName('...')).toBe('document')
    const long = sanitizeFileName(`${'x'.repeat(300)}.pdf`)
    expect(long).toHaveLength(120)
    expect(long.endsWith('.pdf')).toBe(true)
  })

  it('adds an extension only when there is none', () => {
    expect(withExtension('scan', 'png')).toBe('scan.png')
    expect(withExtension('scan.jpeg', 'png')).toBe('scan.jpeg')
    expect(withExtension('scan', undefined)).toBe('scan')
  })

  it('numbers duplicates case-insensitively before the extension', () => {
    const used = new Set<string>()
    expect(uniqueName('a.pdf', used)).toBe('a.pdf')
    expect(uniqueName('A.PDF', used)).toBe('A (2).PDF')
    expect(uniqueName('a.pdf', used)).toBe('a (3).pdf')
    expect(uniqueName('README', used)).toBe('README')
    expect(uniqueName('README', used)).toBe('README (2)')
  })

  it('reads and decodes the last URL segment', () => {
    expect(fileNameFromUrl('https://h.test/a/b/My%20File.pdf?x=1')).toBe('My File.pdf')
    expect(fileNameFromUrl('https://h.test/')).toBeUndefined()
    expect(fileNameFromUrl('not a url')).toBeUndefined()
  })
})
