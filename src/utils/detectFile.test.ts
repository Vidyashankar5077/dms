import { describe, expect, it } from 'vitest'
import { detectFileFromBytes } from './file'

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))

describe('detectFileFromBytes', () => {
  it('recognises PDF and each supported image by content', () => {
    expect(detectFileFromBytes(ascii('%PDF-1.7'))).toMatchObject({ kind: 'pdf', mime: 'application/pdf' })
    expect(detectFileFromBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe('image/png')
    expect(detectFileFromBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe('image/jpeg')
    expect(detectFileFromBytes(ascii('GIF89a....'))?.mime).toBe('image/gif')
    expect(detectFileFromBytes(ascii('RIFF....WEBPVP8 '))?.mime).toBe('image/webp')
    expect(detectFileFromBytes(ascii('BM......'))?.mime).toBe('image/bmp')
  })

  it('never treats SVG, HTML or text as previewable', () => {
    expect(detectFileFromBytes(ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(detectFileFromBytes(ascii('<!doctype html><script>alert(1)</script>'))).toBeNull()
    expect(detectFileFromBytes(ascii('hello world'))).toBeNull()
    expect(detectFileFromBytes(new Uint8Array(0))).toBeNull()
  })
})
