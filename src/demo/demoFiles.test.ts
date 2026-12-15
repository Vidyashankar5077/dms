import { unzlibSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { detectFileFromBytes } from '@/utils/file'
import { createDemoFile, demoKindFor, type DemoSpec } from './demoFiles'

const spec = (key: string): DemoSpec => ({
  key,
  title: 'Invoice (Q1) \\ “quoted”',
  category: 'Professional / Accounts',
  date: '12-02-2024',
  tags: ['RMC', 'Q1'],
  remarks: 'x',
})

/** Finds a key that maps to each demo kind. */
function keyFor(kind: 'pdf' | 'image' | 'unsupported'): string {
  for (let i = 0; i < 100; i += 1) if (demoKindFor(`row-${i}`) === kind) return `row-${i}`
  throw new Error('no key found')
}

describe('demo files', () => {
  it('is deterministic and produces all three kinds', () => {
    expect(demoKindFor('row-7')).toBe(demoKindFor('row-7'))
    const kinds = new Set(Array.from({ length: 50 }, (_, i) => demoKindFor(`row-${i}`)))
    expect(kinds).toEqual(new Set(['pdf', 'image', 'unsupported']))
  })

  it('builds a structurally valid PDF whose xref offsets point at the objects', () => {
    const { bytes, mime } = createDemoFile(spec(keyFor('pdf')))
    const text = new TextDecoder().decode(bytes)
    expect(mime).toBe('application/pdf')
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(detectFileFromBytes(bytes)?.kind).toBe('pdf')

    const xrefAt = Number(/startxref\n(\d+)/.exec(text)?.[1])
    expect(text.slice(xrefAt, xrefAt + 4)).toBe('xref')
    const entries = [...text.slice(xrefAt).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]))
    expect(entries).toHaveLength(5)
    entries.forEach((offset, i) => expect(text.slice(offset, offset + 7)).toBe(`${i + 1} 0 obj`))
  })

  it('escapes PDF string delimiters and non-Latin-1 text', () => {
    const text = new TextDecoder().decode(createDemoFile(spec(keyFor('pdf'))).bytes)
    expect(text).toContain('Invoice \\(Q1\\) \\\\ ?quoted?')
  })

  it('builds a PNG that decodes to the right number of pixels', () => {
    const { bytes, mime } = createDemoFile(spec(keyFor('image')))
    expect(mime).toBe('image/png')
    expect(detectFileFromBytes(bytes)).toMatchObject({ kind: 'image', extension: 'png' })

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([240, 150])
    const idatLength = view.getUint32(33)
    expect(new TextDecoder().decode(bytes.subarray(37, 41))).toBe('IDAT')
    const raw = unzlibSync(bytes.subarray(41, 41 + idatLength))
    expect(raw.length).toBe(150 * (1 + 240 * 3))
  })

  it('makes an unsupported file that is neither PDF nor image', () => {
    const file = createDemoFile(spec(keyFor('unsupported')))
    expect(file.extension).toBe('csv')
    expect(detectFileFromBytes(file.bytes)).toBeNull()
  })
})
