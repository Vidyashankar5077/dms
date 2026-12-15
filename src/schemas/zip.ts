import { z } from 'zod'
import type { ZipInput } from '@/workers/zipProtocol'

/**
 * Validates the message sent to the ZIP worker. It lives on the main-thread
 * side on purpose: the worker bundle stays small (Zod is not shipped into it),
 * and nothing malformed ever crosses the boundary. Only http(s) URLs are
 * accepted, so `javascript:`, `data:`, `blob:` and `file:` can never be fetched.
 */
const demoSpecSchema = z.object({
  key: z.string(),
  title: z.string(),
  category: z.string(),
  date: z.string(),
  tags: z.array(z.string()),
  remarks: z.string(),
})

export const zipInputSchema = z.object({
  name: z.string().min(1).max(300),
  source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('url'), url: z.url({ protocol: /^https?$/ }).max(4096) }),
    z.object({ kind: z.literal('demo'), spec: demoSpecSchema }),
  ]),
})

export const zipInputsSchema = z.array(zipInputSchema).max(5000)

/** Parses the inputs, throwing a ZodError for anything the worker should not see. */
export function validateZipInputs(inputs: readonly ZipInput[]): ZipInput[] {
  return zipInputsSchema.parse(inputs)
}
