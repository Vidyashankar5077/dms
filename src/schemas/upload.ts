import { z } from 'zod'
import { MAJOR_HEADS } from '@/constants/heads'
import { isAllowedFile } from '@/utils/file'

export const uploadFormSchema = z.object({
  documentDate: z.date({ error: 'Select the document date' }),
  majorHead: z.enum(MAJOR_HEADS, { error: 'Select a category' }),
  minorHead: z.string().min(1, 'Select a name or department'),
  tags: z.array(z.string().trim().min(1)).max(20, 'You can add up to 20 tags'),
  remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters'),
  file: z
    .instanceof(File, { error: 'Select a file to upload' })
    .refine(isAllowedFile, 'Only PDF and image files are allowed'),
})

export type UploadFormValues = z.infer<typeof uploadFormSchema>
