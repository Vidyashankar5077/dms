import { z } from 'zod'
import { MAJOR_HEADS } from '@/constants/heads'
import { UPLOAD_LIMITS } from '@/constants/upload'
import { formatFileSize, isAllowedFile, sniffFileKind } from '@/utils/file'

export const uploadTagSchema = z
  .string()
  .trim()
  .min(1, 'Tags cannot be empty')
  .max(UPLOAD_LIMITS.maxTagLength, `Tags can be at most ${UPLOAD_LIMITS.maxTagLength} characters`)

/** The document file: declared type, size, then actual content (magic bytes). */
export const uploadFileSchema = z
  .instanceof(File, { error: 'Select a file to upload' })
  .refine((file) => file.size > 0, 'The selected file is empty')
  .refine(
    (file) => file.size <= UPLOAD_LIMITS.maxFileBytes,
    `The file is too large. The maximum size is ${formatFileSize(UPLOAD_LIMITS.maxFileBytes)}`,
  )
  .refine(isAllowedFile, 'Only PDF and image files are allowed')
  .refine(
    async (file) => (await sniffFileKind(file)) !== null,
    'The file content is not a valid PDF or image',
  )

export const uploadFormSchema = z.object({
  documentDate: z.date({ error: 'Select the document date' }),
  majorHead: z.enum(MAJOR_HEADS, { error: 'Select a category' }),
  minorHead: z.string().min(1, 'Select a name or department'),
  tags: z.array(uploadTagSchema).max(UPLOAD_LIMITS.maxTags, `You can add up to ${UPLOAD_LIMITS.maxTags} tags`),
  remarks: z
    .string()
    .trim()
    .max(UPLOAD_LIMITS.maxRemarksLength, `Remarks must be at most ${UPLOAD_LIMITS.maxRemarksLength} characters`),
  file: uploadFileSchema,
})

export type UploadFormValues = z.infer<typeof uploadFormSchema>
