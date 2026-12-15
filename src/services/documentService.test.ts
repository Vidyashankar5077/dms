import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UploadFormValues } from '@/schemas/upload'
import { apiClient } from './apiClient'
import { uploadDocument } from './documentService'
import { ApiError } from './errors'
import { saveSession } from './sessionPersistence'
import { searchTags } from './tagService'

const original = apiClient.defaults.adapter
let seen: InternalAxiosRequestConfig | undefined

/** The success body is a generic placeholder: the real one is unverified. */
const reply =
  (status: number, data: unknown, progress?: { loaded: number; total: number }[]): AxiosAdapter =>
  async (config) => {
    seen = config
    for (const p of progress ?? []) config.onUploadProgress?.({ ...p, bytes: 0, lengthComputable: true })
    const response = { data, status, statusText: '', headers: {}, config }
    if (status >= 400) throw new AxiosError('x', AxiosError.ERR_BAD_REQUEST, config, {}, response)
    return response
  }

const values: UploadFormValues = {
  documentDate: new Date(2024, 1, 12),
  majorHead: 'Personal',
  minorHead: 'Emily',
  tags: ['a'],
  remarks: '',
  file: new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' }),
}

beforeEach(() => {
  localStorage.clear()
  seen = undefined
  saveSession({ token: 'tok', mobileNumber: '9000000000' })
})
afterEach(() => {
  apiClient.defaults.adapter = original
})

describe('uploadDocument', () => {
  it('POSTs multipart form data to /saveDocumentEntry with the token header', async () => {
    apiClient.defaults.adapter = reply(200, { status: true })
    await uploadDocument({ values, userId: 'u1' })

    expect(seen?.url).toBe('/saveDocumentEntry')
    expect(seen?.method).toBe('post')
    expect(seen?.data).toBeInstanceOf(FormData)
    expect(seen?.headers.get('token')).toBe('tok')
    // Content-Type must not be forced to anything but what the browser/axios derive.
    expect(String(seen?.headers.get('Content-Type') ?? '')).not.toBe('application/json')
  })

  it('reports upload progress from the transport', async () => {
    apiClient.defaults.adapter = reply(200, { status: true }, [
      { loaded: 25, total: 100 },
      { loaded: 100, total: 100 },
    ])
    const onProgress = vi.fn()
    await uploadDocument({ values, userId: 'u1', onProgress })
    expect(onProgress).toHaveBeenNthCalledWith(1, { loaded: 25, total: 100 })
    expect(onProgress).toHaveBeenNthCalledWith(2, { loaded: 100, total: 100 })
  })

  it('surfaces a server rejection as a business ApiError with the server message', async () => {
    apiClient.defaults.adapter = reply(200, { status: false, message: 'Invalid file' })
    await expect(uploadDocument({ values, userId: 'u1' })).rejects.toMatchObject({
      kind: 'business',
      message: 'Invalid file',
    })
  })

  it('rejects an unusable success body instead of pretending it worked', async () => {
    apiClient.defaults.adapter = reply(200, 'OK')
    await expect(uploadDocument({ values, userId: 'u1' })).rejects.toBeInstanceOf(ApiError)
  })

  it('passes an AbortSignal through so uploads can be cancelled', async () => {
    apiClient.defaults.adapter = reply(200, { status: true })
    const controller = new AbortController()
    await uploadDocument({ values, userId: 'u1', signal: controller.signal })
    expect(seen?.signal).toBe(controller.signal)
  })
})

describe('searchTags', () => {
  it('POSTs { term } to /documentTags and returns parsed suggestions', async () => {
    apiClient.defaults.adapter = reply(200, ['RMC', 'rmc', ' Work '])
    const tags = await searchTags('r')
    expect(seen?.url).toBe('/documentTags')
    expect(JSON.parse(seen?.data as string)).toEqual({ term: 'r' })
    expect(seen?.headers.get('token')).toBe('tok')
    expect(tags).toEqual(['RMC', 'Work'])
  })
})
