import { afterEach, describe, expect, it, vi } from 'vitest'
import { FileAccessError } from './fileErrors'
import { loadFile } from './fileService'
import type { FileSource } from './fileSource'

const remote: FileSource = { kind: 'remote', url: 'https://files.test/a', fileName: 'scan' }
const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))

function stubFetch(impl: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(impl)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('loadFile (remote)', () => {
  it('identifies a PDF by content, adds the missing extension, and sends no credentials or token', async () => {
    const fetchMock = stubFetch(() => new Response(ascii('%PDF-1.7 body'), { headers: { 'content-type': 'application/octet-stream' } }))
    const file = await loadFile(remote)
    expect(file).toMatchObject({ kind: 'pdf', mime: 'application/pdf', fileName: 'scan.pdf' })
    expect(file.blob.type).toBe('application/pdf')
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: 'omit' })
    expect(JSON.stringify(fetchMock.mock.calls[0]?.[1])).not.toContain('token')
  })

  it('trusts the bytes over a lying Content-Type, in both directions', async () => {
    stubFetch(() => new Response(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0]), { headers: { 'content-type': 'text/html' } }))
    expect(await loadFile(remote)).toMatchObject({ kind: 'image', mime: 'image/jpeg', fileName: 'scan.jpg' })

    stubFetch(() => new Response(ascii('<script>alert(1)</script>'), { headers: { 'content-type': 'image/png' } }))
    const spoofed = await loadFile(remote)
    expect(spoofed.kind).toBe('other')
    expect(spoofed.fileName).toBe('scan')
  })

  it('never previews an SVG, even when served as an image', async () => {
    stubFetch(() => new Response(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>'), { headers: { 'content-type': 'image/svg+xml' } }))
    expect((await loadFile(remote)).kind).toBe('other')
  })

  it('turns HTTP failures into explained errors', async () => {
    stubFetch(() => new Response('no', { status: 404 }))
    await expect(loadFile(remote)).rejects.toMatchObject({ kind: 'not-found' })
    stubFetch(() => new Response('no', { status: 403 }))
    await expect(loadFile(remote)).rejects.toMatchObject({ kind: 'unauthorized', status: 403 })
    stubFetch(() => new Response('no', { status: 500 }))
    await expect(loadFile(remote)).rejects.toMatchObject({ kind: 'http', status: 500 })
  })

  it('reports a blocked or unreachable host as a network/CORS problem', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const error = await loadFile(remote).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(FileAccessError)
    expect((error as FileAccessError).kind).toBe('network')
    expect((error as FileAccessError).message).toContain('CORS')
  })

  it('passes cancellation through as an aborted error', async () => {
    stubFetch(() => Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    await expect(loadFile(remote)).rejects.toMatchObject({ kind: 'aborted' })
  })

  it('refuses a source with no file', async () => {
    await expect(loadFile({ kind: 'unavailable', reason: 'not-provided' })).rejects.toThrow('no file location')
  })
})
