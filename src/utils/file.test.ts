import { describe, expect, it } from 'vitest'
import { formatFileSize, isAllowedFile, sniffFileKind } from './file'

const file = (bytes: number[] | string, name: string, type: string) =>
  new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name, { type })

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0x10]

describe('sniffFileKind', () => {
  it('recognises a PDF, even with a little leading junk', async () => {
    expect(await sniffFileKind(file('%PDF-1.7\n...', 'a.pdf', 'application/pdf'))).toBe('pdf')
    expect(await sniffFileKind(file('\n\n%PDF-1.4', 'a.pdf', 'application/pdf'))).toBe('pdf')
  })

  it('recognises common image formats from their bytes', async () => {
    expect(await sniffFileKind(file(PNG, 'a.png', 'image/png'))).toBe('image')
    expect(await sniffFileKind(file(JPEG, 'a.jpg', 'image/jpeg'))).toBe('image')
    expect(await sniffFileKind(file('GIF89a....', 'a.gif', 'image/gif'))).toBe('image')
    expect(await sniffFileKind(file('RIFF\0\0\0\0WEBPVP8 ', 'a.webp', 'image/webp'))).toBe('image')
    expect(await sniffFileKind(file('BM......', 'a.bmp', 'image/bmp'))).toBe('image')
  })

  it('rejects content that is neither, whatever the name or declared type says', async () => {
    expect(await sniffFileKind(file('MZ\x90\x00 executable', 'invoice.pdf', 'application/pdf'))).toBeNull()
    expect(await sniffFileKind(file('plain text', 'photo.png', 'image/png'))).toBeNull()
    expect(await sniffFileKind(file('', 'empty.pdf', 'application/pdf'))).toBeNull()
  })
})

describe('isAllowedFile', () => {
  it('requires an allowed extension and, when declared, an allowed MIME type', () => {
    expect(isAllowedFile(file('x', 'a.pdf', 'application/pdf'))).toBe(true)
    expect(isAllowedFile(file('x', 'A.PNG', 'image/png'))).toBe(true)
    expect(isAllowedFile(file('x', 'a.pdf', ''))).toBe(true)
    expect(isAllowedFile(file('x', 'a.txt', 'text/plain'))).toBe(false)
    expect(isAllowedFile(file('x', 'a.exe', 'application/pdf'))).toBe(false)
    expect(isAllowedFile(file('x', 'a.pdf', 'application/zip'))).toBe(false)
  })
})

describe('formatFileSize', () => {
  it('formats bytes, KB and MB', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10 MB')
  })
})
