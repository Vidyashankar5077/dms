import { adaptSaveDocumentResponse, type SaveDocumentResult } from '@/adapters/documentAdapters'
import { UPLOAD_TIMEOUT_MS } from '@/constants/upload'
import type { UploadFormValues } from '@/schemas/upload'
import { apiClient } from './apiClient'
import { buildUploadFormData, buildUploadMetadata } from './uploadRequest'

export interface UploadProgressEvent {
  loaded: number
  /** Undefined when the browser cannot determine the total size. */
  total: number | undefined
}

export interface UploadDocumentArgs {
  values: UploadFormValues
  userId: string
  signal?: AbortSignal
  onProgress?: (event: UploadProgressEvent) => void
}

/** POST /saveDocumentEntry: uploads the file and its metadata. */
export async function uploadDocument({
  values,
  userId,
  signal,
  onProgress,
}: UploadDocumentArgs): Promise<SaveDocumentResult> {
  const metadata = buildUploadMetadata(values, userId)
  const body = buildUploadFormData(values.file, metadata)

  const response = await apiClient.post<unknown>('/saveDocumentEntry', body, {
    signal,
    timeout: UPLOAD_TIMEOUT_MS,
    onUploadProgress: (event) => onProgress?.({ loaded: event.loaded, total: event.total }),
  })
  return adaptSaveDocumentResponse(response.data)
}
