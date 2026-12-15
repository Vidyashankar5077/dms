import { uploadMetadataSchema, type UploadMetadata } from '@/schemas/api/document'
import type { UploadFormValues } from '@/schemas/upload'
import { formatApiDate } from '@/utils/date'

/** Maps validated form values to the API's metadata object (and validates it). */
export function buildUploadMetadata(values: UploadFormValues, userId: string): UploadMetadata {
  return uploadMetadataSchema.parse({
    major_head: values.majorHead,
    minor_head: values.minorHead,
    document_date: formatApiDate(values.documentDate),
    document_remarks: values.remarks,
    tags: values.tags.map((tag) => ({ tag_name: tag })),
    user_id: userId,
  })
}

/**
 * Builds the multipart body: `file` (binary) plus `data` (a JSON STRING, as in
 * the Postman collection). The Content-Type header is deliberately not set
 * anywhere so the browser can add the multipart boundary itself.
 */
export function buildUploadFormData(file: File, metadata: UploadMetadata): FormData {
  const form = new FormData()
  form.append('file', file)
  form.append('data', JSON.stringify(metadata))
  return form
}
