import { describe, expect, it } from 'vitest'
import { isApiError } from '@/services/errors'
import { adaptSearchResponse, ROW_FIELD_KEYS } from './searchAdapters'

/**
 * These fixtures are SYNTHETIC: they exercise the adapter's rules against the
 * candidate layouts. They are not captured API responses (none exist yet).
 */
const row = {
  major_head: 'Professional',
  minor_head: 'Accounts',
  document_date: '12-02-2024',
  document_remarks: 'Q1 invoice',
  tags: [{ tag_name: 'RMC' }, { tag_name: 'Q1' }],
  user_id: 'u1',
}

function failure(raw: unknown) {
  try {
    adaptSearchResponse(raw, 0)
  } catch (error) {
    return error
  }
  throw new Error('expected the adapter to throw')
}

describe('adaptSearchResponse', () => {
  it('reads a { data: [...] } envelope with a DataTables-style total', () => {
    const page = adaptSearchResponse({ data: [row], recordsTotal: 90, recordsFiltered: 42 }, 0)
    expect(page.total).toBe(42)
    expect(page.rows).toHaveLength(1)
    expect(page.rows[0]).toMatchObject({
      majorHead: 'Professional',
      minorHead: 'Accounts',
      documentDate: '12-02-2024',
      remarks: 'Q1 invoice',
      tags: ['RMC', 'Q1'],
      uploadedBy: 'u1',
    })
  })

  it('falls back to recordsTotal, then to an unknown total', () => {
    expect(adaptSearchResponse({ data: [row], recordsTotal: 7 }, 0).total).toBe(7)
    expect(adaptSearchResponse({ data: [row] }, 0).total).toBeUndefined()
    expect(adaptSearchResponse({ data: [row], recordsTotal: 'many' }, 0).total).toBeUndefined()
  })

  it('accepts a bare array', () => {
    expect(adaptSearchResponse([row], 0).rows).toHaveLength(1)
  })

  it('treats an empty page as valid, not as an error', () => {
    const page = adaptSearchResponse({ data: [], recordsTotal: 0 }, 0)
    expect(page.rows).toEqual([])
    expect(page.total).toBe(0)
    expect(page.sampleShape).toBeUndefined()
  })

  it('does not invent ids, file names or file URLs', () => {
    const [first] = adaptSearchResponse({ data: [{ ...row, id: 99, file_name: 'a.pdf', file_url: 'http://x' }] }, 0).rows
    expect(first?.id).toBeUndefined()
    expect(first?.fileName).toBeUndefined()
    expect(first?.fileUrl).toBeUndefined()
  })

  it('uses positional keys that continue across pages, and never calls them ids', () => {
    const page = adaptSearchResponse({ data: [row, row] }, 20)
    expect(page.rows.map((r) => r.key)).toEqual(['row-20', 'row-21'])
    expect(page.rows.every((r) => r.id === undefined)).toBe(true)
  })

  it('reports response fields it did not map, without values', () => {
    const page = adaptSearchResponse({ data: [{ ...row, secret_code: 'hunter2', size: 4 }] }, 0)
    expect(page.unmappedKeys).toEqual(['secret_code', 'size'])
    expect(page.sampleShape).toContain('secret_code')
    expect(page.sampleShape).not.toContain('hunter2')
  })

  it('accepts string tags and a missing tag list', () => {
    expect(adaptSearchResponse({ data: [{ ...row, tags: ['a', ' b '] }] }, 0).rows[0]?.tags).toEqual(['a', 'b'])
    const { tags: _omit, ...withoutTags } = row
    expect(adaptSearchResponse({ data: [withoutTags] }, 0).rows[0]?.tags).toEqual([])
  })

  it('fails closed, with the masked structure, on an unknown envelope', () => {
    const error = failure({ result: { items: [row] }, token: 'abc' })
    expect(isApiError(error) && error.kind).toBe('unexpected-response')
    expect(isApiError(error) && error.details).toContain('result')
    expect(isApiError(error) && error.details).not.toContain('abc')
  })

  it('fails closed when rows hold no recognised field at all', () => {
    const error = failure({ data: [{ docName: 'a.pdf', docId: 3 }] })
    expect(isApiError(error) && error.kind).toBe('unexpected-response')
    expect(isApiError(error) && error.details).toContain('docName')
  })

  it('fails closed on non-object rows and malformed tags', () => {
    expect(isApiError(failure({ data: ['a.pdf'] }))).toBe(true)
    expect(isApiError(failure({ data: [{ ...row, tags: 'RMC,Q1' }] }))).toBe(true)
    expect(isApiError(failure({ data: [{ ...row, tags: [{ name: 'x' }] }] }))).toBe(true)
  })

  it('rejects non-collection bodies', () => {
    expect(isApiError(failure(null))).toBe(true)
    expect(isApiError(failure('ok'))).toBe(true)
    expect(isApiError(failure({ data: 'none' }))).toBe(true)
  })
})

describe('configurable id / file keys', () => {
  const keys = { ...ROW_FIELD_KEYS, id: ['doc_id'], fileName: ['name'], fileUrl: ['file_path'] }

  it('leaves id, file name and file URL unmapped unless the environment names them', () => {
    expect(ROW_FIELD_KEYS.id).toBeNull()
    expect(ROW_FIELD_KEYS.fileName).toBeNull()
    expect(ROW_FIELD_KEYS.fileUrl).toBeNull()
  })

  it('maps them from the configured field names and uses the id as the row key', () => {
    const page = adaptSearchResponse(
      { data: [{ ...row, doc_id: 41, name: 'a.pdf', file_path: 'https://f.test/a.pdf' }, { ...row, doc_id: 42 }] },
      0,
      keys,
    )
    expect(page.rows[0]).toMatchObject({ id: '41', key: '41', fileName: 'a.pdf', fileUrl: 'https://f.test/a.pdf' })
    expect(page.rows[1]).toMatchObject({ id: '42', fileUrl: undefined })
    expect(page.unmappedKeys).toEqual([])
  })

  it('falls back to positional keys if ids repeat', () => {
    const page = adaptSearchResponse({ data: [{ ...row, doc_id: 1 }, { ...row, doc_id: 1 }] }, 10, keys)
    expect(page.rows.map((r) => r.key)).toEqual(['row-10', 'row-11'])
  })
})
