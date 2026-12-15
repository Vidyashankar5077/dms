import { z } from 'zod'
import { MAJOR_HEADS } from '@/constants/heads'

export const searchFormSchema = z
  .object({
    query: z.string().trim().max(200),
    majorHead: z.union([z.literal(''), z.enum(MAJOR_HEADS)]),
    minorHead: z.string(),
    tags: z.array(z.string().trim().min(1)),
    /** Sent as the API's existing `uploaded_by` field. Empty = no filter (the payload is unchanged). */
    uploadedBy: z.string().trim().max(100),
    fromDate: z.date().optional(),
    toDate: z.date().optional(),
  })
  .refine((v) => !v.fromDate || !v.toDate || v.fromDate <= v.toDate, {
    message: '"To" date must be on or after the "From" date',
    path: ['toDate'],
  })

export type SearchFormValues = z.infer<typeof searchFormSchema>
