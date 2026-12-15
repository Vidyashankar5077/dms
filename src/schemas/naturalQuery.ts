import { z } from 'zod'
import { MAJOR_HEADS } from '@/constants/heads'

/**
 * Contract of the optional AI endpoint (`/api/nl-search`, a Vercel Function). The function validates
 * the same shapes on its side (api/nl-search.ts keeps its own copy so it stays deployable on its own;
 * `api/nl-search.test.ts` checks that the two agree).
 */
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const nlSearchRequestSchema = z.object({
  query: z.string().trim().min(1).max(300),
  /** Today, so "last week" means the same thing on the server as on the user's clock. */
  today: isoDay,
  /** The names/departments this deployment offers: the model may only choose from these. */
  heads: z.record(z.enum(MAJOR_HEADS), z.array(z.string().max(50)).max(50)),
})
export type NlSearchRequest = z.infer<typeof nlSearchRequestSchema>

export const nlSearchResponseSchema = z.object({
  filters: z.object({
    majorHead: z.enum(MAJOR_HEADS).nullable(),
    minorHead: z.string().max(50).nullable(),
    tags: z.array(z.string().max(50)).max(20),
    fromDate: isoDay.nullable(),
    toDate: isoDay.nullable(),
    text: z.string().max(200).nullable(),
  }),
})
export type NlSearchResponse = z.infer<typeof nlSearchResponseSchema>
