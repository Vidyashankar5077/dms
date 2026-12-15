import { describe, expect, it } from 'vitest'
import type { UploadFormValues } from '@/schemas/upload'
import { buildUploadFormData, buildUploadMetadata } from './uploadRequest'

const file = new File(['%PDF-1.7'], 'order.pdf', { type: 'application/pdf' })

const values: UploadFormValues = {
  documentDate: new Date(2024, 1, 12), // 12 Feb 2024 (local time)
  majorHead: 'Professional',
  minorHead: 'Accounts',
  tags: ['RMC', '2024'],
  remarks: 'Test Remarks',
  file,
}

describe('buildUploadMetadata', () => {
  it('produces exactly the keys of the Postman example', () => {
    expect(buildUploadMetadata(values, 'user-1')).toEqual({
      major_head: 'Professional',
      minor_head: 'Accounts',
      document_date: '12-02-2024',
      document_remarks: 'Test Remarks',
      tags: [{ tag_name: 'RMC' }, { tag_name: '2024' }],
      user_id: 'user-1',
    })
  })

  it('zero-pads day and month in the date', () => {
    const meta = buildUploadMetadata({ ...values, documentDate: new Date(2025, 0, 5) }, 'u')
    expect(meta.document_date).toBe('05-01-2025')
  })

  it('sends an empty tag list and remarks as-is', () => {
    const meta = buildUploadMetadata({ ...values, tags: [], remarks: '' }, 'u')
    expect(meta.tags).toEqual([])
    expect(meta.document_remarks).toBe('')
  })
})

describe('buildUploadFormData', () => {
  it('puts the file in `file` and the metadata in `data` as a JSON string', () => {
    const metadata = buildUploadMetadata(values, 'user-1')
    const form = buildUploadFormData(file, metadata)

    expect([...form.keys()].sort()).toEqual(['data', 'file'])
    expect(form.get('file')).toBeInstanceOf(File)
    expect((form.get('file') as File).name).toBe('order.pdf')

    const data = form.get('data')
    expect(typeof data).toBe('string')
    expect(JSON.parse(data as string)).toEqual(metadata)
  })
})
