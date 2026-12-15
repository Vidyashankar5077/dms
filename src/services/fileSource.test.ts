import { describe, expect, it } from 'vitest'
import { demoExtensionFor, demoKindFor } from '@/demo/demoFiles'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { getFileSource, resolveFileUrl } from './fileSource'

const row = (overrides: Partial<DocumentRecord> = {}): DocumentRecord => ({
  key: 'row-3',
  id: undefined,
  fileName: undefined,
  fileUrl: undefined,
  majorHead: 'Professional',
  minorHead: 'Accounts',
  documentDate: '12-02-2024',
  remarks: 'Q1 invoice',
  tags: ['RMC'],
  uploadedBy: undefined,
  ...overrides,
})

describe('resolveFileUrl', () => {
  it('accepts absolute http(s) URLs', () => {
    expect(resolveFileUrl('https://files.test/a.pdf', undefined)).toEqual({ ok: true, url: 'https://files.test/a.pdf' })
    expect(resolveFileUrl(' http://files.test/a b.pdf ', undefined)).toMatchObject({ ok: true })
  })

  it('rejects script, data and blob schemes taken from a response', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'blob:https://x/1', 'file:///c:/a.pdf', 'ftp://h/a']) {
      expect(resolveFileUrl(bad, 'https://base.test')).toEqual({ ok: false, reason: 'invalid-url' })
    }
  })

  it('resolves relative URLs only against a configured base', () => {
    expect(resolveFileUrl('/uploads/a.pdf', undefined)).toEqual({ ok: false, reason: 'relative-url' })
    expect(resolveFileUrl('uploads/a.pdf', undefined)).toEqual({ ok: false, reason: 'relative-url' })
    expect(resolveFileUrl('/uploads/a.pdf', 'https://base.test/app/')).toEqual({
      ok: true,
      url: 'https://base.test/uploads/a.pdf',
    })
  })

  it('reports a missing value as not provided', () => {
    expect(resolveFileUrl(undefined, undefined)).toEqual({ ok: false, reason: 'not-provided' })
    expect(resolveFileUrl('   ', 'https://base.test')).toEqual({ ok: false, reason: 'not-provided' })
  })
})

describe('getFileSource', () => {
  it('is unavailable when there is no URL and demo mode is off', () => {
    expect(getFileSource(row(), { demoEnabled: false })).toEqual({ kind: 'unavailable', reason: 'not-provided' })
  })

  it('uses a labelled demo source only when demo mode is on', () => {
    const source = getFileSource(row(), { demoEnabled: true })
    expect(source.kind).toBe('demo')
    // The extension always matches the generated content, even for kinds with no magic bytes.
    expect(source.kind === 'demo' && source.fileName).toBe(`Demo Q1 invoice.${demoExtensionFor(demoKindFor('row-3'))}`)
    expect(source.kind === 'demo' && source.fileName).toMatch(/\.(pdf|png|csv)$/)
  })

  it('prefers the real URL over demo, and names it from the row then the URL', () => {
    const real = getFileSource(row({ fileUrl: 'https://f.test/x/report.pdf' }), { demoEnabled: true })
    expect(real).toEqual({ kind: 'remote', url: 'https://f.test/x/report.pdf', fileName: 'report.pdf' })
    const named = getFileSource(row({ fileUrl: 'https://f.test/1', fileName: 'Audit 2024.pdf' }), { demoEnabled: false })
    expect(named.kind === 'remote' && named.fileName).toBe('Audit 2024.pdf')
  })

  it('does not fall back to demo for a present-but-invalid URL when demo is off', () => {
    expect(getFileSource(row({ fileUrl: 'javascript:alert(1)' }), { demoEnabled: false })).toEqual({
      kind: 'unavailable',
      reason: 'invalid-url',
    })
  })
})
