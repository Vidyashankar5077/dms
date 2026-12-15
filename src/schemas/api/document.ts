import { z } from 'zod'
import { MAJOR_HEADS } from '@/constants/heads'

/**
 * The JSON placed (as a string) in the `data` field of POST /saveDocumentEntry.
 * Key names are exactly those in the Postman collection.
 */
export const uploadMetadataSchema = z.object({
  major_head: z.enum(MAJOR_HEADS),
  minor_head: z.string().min(1),
  /** DD-MM-YYYY (assumption A-5). */
  document_date: z.string().regex(/^\d{2}-\d{2}-\d{4}$/),
  document_remarks: z.string(),
  tags: z.array(z.object({ tag_name: z.string().min(1) })),
  /** Meaning and expected value are unverified (assumption A-8). */
  user_id: z.string().min(1),
})

export type UploadMetadata = z.infer<typeof uploadMetadataSchema>

/** Request body of POST /documentTags. */
export const documentTagsRequestSchema = z.object({
  term: z.string(),
})
