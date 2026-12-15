import { describe, expect, it } from 'vitest'
import { UPLOAD_LIMITS } from '@/constants/upload'
import { uploadFileSchema, uploadFormSchema } from './upload'

const pdf = (extra = '') => new File([`%PDF-1.7${extra}`], 'doc.pdf', { type: 'application/pdf' })

const validValues = () => ({
  documentDate: new Date(2024, 1, 12),
  majorHead: 'Professional' as const,
  minorHead: 'Accounts',
  tags: ['RMC', '2024'],
  remarks: 'Test',
  file: pdf(),
})

async function firstError(file: unknown): Promise<string | undefined> {
  const result = await uploadFileSchema.safeParseAsync(file)
  return result.success ? undefined : result.error.issues[0]?.message
}

describe('uploadFileSchema', () => {
  it('accepts a real PDF', async () => {
    expect(await firstError(pdf())).toBeUndefined()
  })

  it('rejects a missing file, an empty file and a wrong type', async () => {
    expect(await firstError(undefined)).toBe('Select a file to upload')
    expect(await firstError(new File([], 'a.pdf', { type: 'application/pdf' }))).toBe('The selected file is empty')
    expect(await firstError(new File(['hi'], 'a.txt', { type: 'text/plain' }))).toBe(
      'Only PDF and image files are allowed',
    )
  })

  it('rejects a file whose bytes are not a PDF or image even if name and type claim it is', async () => {
    const fake = new File(['not really a pdf'], 'invoice.pdf', { type: 'application/pdf' })
    expect(await firstError(fake)).toBe('The file content is not a valid PDF or image')
  })

  it('rejects a file over the size limit', async () => {
    const big = pdf()
    Object.defineProperty(big, 'size', { value: UPLOAD_LIMITS.maxFileBytes + 1 })
    expect(await firstError(big)).toMatch(/too large/i)
  })
})

describe('uploadFormSchema', () => {
  it('accepts a complete, valid form', async () => {
    expect((await uploadFormSchema.safeParseAsync(validValues())).success).toBe(true)
  })

  it('reports each missing required field', async () => {
    const result = await uploadFormSchema.safeParseAsync({ tags: [], remarks: '', minorHead: '' })
    expect(result.success).toBe(false)
    const paths = result.success ? [] : result.error.issues.map((i) => i.path[0])
    expect(paths).toEqual(expect.arrayContaining(['documentDate', 'majorHead', 'minorHead', 'file']))
  })

  it('limits the number and length of tags and the remarks length', async () => {
    const tooMany = await uploadFormSchema.safeParseAsync({
      ...validValues(),
      tags: Array.from({ length: UPLOAD_LIMITS.maxTags + 1 }, (_, i) => `t${i}`),
    })
    expect(tooMany.success).toBe(false)

    const tooLong = await uploadFormSchema.safeParseAsync({
      ...validValues(),
      tags: ['x'.repeat(UPLOAD_LIMITS.maxTagLength + 1)],
    })
    expect(tooLong.success).toBe(false)

    const longRemarks = await uploadFormSchema.safeParseAsync({
      ...validValues(),
      remarks: 'x'.repeat(UPLOAD_LIMITS.maxRemarksLength + 1),
    })
    expect(longRemarks.success).toBe(false)
  })

  it('rejects an unknown category', async () => {
    expect((await uploadFormSchema.safeParseAsync({ ...validValues(), majorHead: 'Company' })).success).toBe(false)
  })
})
