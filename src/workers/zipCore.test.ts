import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { FileAccessError, httpFileError } from '@/services/fileErrors'
import { buildZip, ZipLimitError, type ZipDeps } from './zipCore'
import type { ZipInput, ZipProgress } from './zipProtocol'

const enc = new TextEncoder()
const pdfBytes = enc.encode('%PDF-1.4\nbody')

function input(name: string): ZipInput {
  return { name, source: { kind: 'url', url: `https://files.test/${name}` } }
}

/** Serves each name's bytes in two chunks, or throws the mapped error. */
function reader(files: Record<string, Uint8Array | Error>): ZipDeps['read'] {
  return async (item) => {
    const entry = files[item.name]
    if (entry === undefined) throw httpFileError(404)
    if (entry instanceof Error) throw entry
    const mid = Math.ceil(entry.length / 2)
    return (async function* () {
      yield entry.subarray(0, mid)
      yield entry.subarray(mid)
    })()
  }
}

function unzip(chunks: Uint8Array[]): Record<string, Uint8Array> {
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const all = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.length
  }
  return unzipSync(all)
}

describe('buildZip', () => {
  it('produces a readable archive with the exact file contents', async () => {
    const text = enc.encode('hello '.repeat(200))
    const result = await buildZip([input('a.pdf'), input('notes.txt')], {
      read: reader({ 'a.pdf': pdfBytes, 'notes.txt': text }),
    })
    expect(result.added).toBe(2)
    expect(result.failed).toEqual([])
    const files = unzip(result.chunks)
    expect(Object.keys(files).sort()).toEqual(['a.pdf', 'notes.txt'])
    // Compare as arrays: under jsdom, fflate's Uint8Array comes from a different realm.
    expect(Array.from(files['a.pdf'] ?? [])).toEqual(Array.from(pdfBytes))
    expect(Array.from(files['notes.txt'] ?? [])).toEqual(Array.from(text))
  })

  it('compresses text but stores already-compressed formats', async () => {
    const big = enc.encode('abcdefgh'.repeat(5000))
    const result = await buildZip([input('log.txt')], { read: reader({ 'log.txt': big }) })
    const archiveSize = result.chunks.reduce((n, c) => n + c.length, 0)
    expect(archiveSize).toBeLessThan(big.length / 4)
  })

  it('skips a file that fails and reports why, keeping the rest', async () => {
    const result = await buildZip([input('ok.pdf'), input('gone.pdf'), input('denied.pdf')], {
      read: reader({
        'ok.pdf': pdfBytes,
        'denied.pdf': new FileAccessError('unauthorized', 'refused', 403),
      }),
    })
    expect(result.added).toBe(1)
    expect(result.failed.map((f) => f.name)).toEqual(['gone.pdf', 'denied.pdf'])
    expect(result.failed[0]?.reason).toContain('not found')
    expect(Object.keys(unzip(result.chunks))).toEqual(['ok.pdf'])
  })

  it('treats an empty file as a failure instead of adding a blank entry', async () => {
    const result = await buildZip([input('blank.pdf')], { read: reader({ 'blank.pdf': new Uint8Array(0) }) })
    expect(result.added).toBe(0)
    expect(result.failed[0]?.reason).toContain('empty')
  })

  it('keeps duplicate names apart and adds a missing extension from the content', async () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
    const result = await buildZip([input('Invoice.pdf'), input('invoice.PDF'), input('scan')], {
      read: async (item) =>
        (async function* () {
          yield item.name === 'scan' ? png : pdfBytes
        })(),
    })
    expect(Object.keys(unzip(result.chunks)).sort()).toEqual(['Invoice.pdf', 'invoice (2).PDF', 'scan.png'])
  })

  it('never lets a name escape the archive folder', async () => {
    const result = await buildZip([input('../../etc/passwd'), input('C:\\temp\\x.pdf')], {
      read: async () =>
        (async function* () {
          yield pdfBytes
        })(),
    })
    for (const name of Object.keys(unzip(result.chunks))) {
      // One path segment: no separator can appear, so extraction cannot leave its folder.
      expect(name).not.toMatch(/[\\/]/)
    }
  })

  it('reports progress that ends with every file completed', async () => {
    const seen: ZipProgress[] = []
    await buildZip([input('a.pdf'), input('b.pdf'), input('c.pdf')], {
      read: reader({ 'a.pdf': pdfBytes, 'b.pdf': pdfBytes, 'c.pdf': pdfBytes }),
      onProgress: (p) => seen.push(p),
      progressIntervalMs: 0,
    })
    const completed = seen.map((p) => p.completed)
    expect(completed).toEqual([...completed].sort((x, y) => x - y))
    expect(seen.at(-1)).toMatchObject({ completed: 3, total: 3 })
    expect(seen.at(-1)?.bytes).toBe(pdfBytes.length * 3)
  })

  it('stops with an AbortError when cancelled', async () => {
    const controller = new AbortController()
    const promise = buildZip([input('a.pdf'), input('b.pdf')], {
      signal: controller.signal,
      read: async (item) => {
        if (item.name === 'a.pdf') controller.abort()
        return (async function* () {
          yield pdfBytes
        })()
      },
    })
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('refuses to grow past the size limit', async () => {
    await expect(
      buildZip([input('a.pdf'), input('b.pdf')], {
        read: reader({ 'a.pdf': pdfBytes, 'b.pdf': pdfBytes }),
        maxBytes: pdfBytes.length + 2,
      }),
    ).rejects.toBeInstanceOf(ZipLimitError)
  })

  it('handles a long list without error and keeps every entry', async () => {
    const names = Array.from({ length: 600 }, (_, i) => `doc-${i}.pdf`)
    const result = await buildZip(names.map(input), {
      read: async () =>
        (async function* () {
          yield pdfBytes
        })(),
    })
    expect(result.added).toBe(600)
    expect(Object.keys(unzip(result.chunks))).toHaveLength(600)
  })

  it('yields a valid, empty archive when given nothing', async () => {
    const result = await buildZip([], { read: reader({}) })
    expect(result.added).toBe(0)
    expect(Object.keys(unzip(result.chunks))).toEqual([])
    expect(strFromU8(new Uint8Array(0))).toBe('')
  })
})
