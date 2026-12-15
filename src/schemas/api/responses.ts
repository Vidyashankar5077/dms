import { z } from 'zod'

/**
 * Runtime schemas for API RESPONSES.
 *
 * Only what has been verified (or is a clearly labelled candidate; see
 * `docs/API_INTEGRATION_DOCUMENTATION.md` §5) is described here. They are
 * deliberately permissive about extra keys (`looseObject`) and strict about
 * the pieces the UI depends on, so a backend that adds fields keeps working
 * while one that changes a field's type is caught at the boundary.
 */

/** Any JSON object (not an array, not null). */
export const objectBodySchema = z.record(z.string(), z.unknown())

/** A count the server reports (DataTables `recordsTotal` etc.). */
const countSchema = z.number().int().nonnegative()

/**
 * POST /searchDocumentEntry envelope (assumption A-22/A-23): a bare array of
 * rows, or an object whose `data` is that array, optionally with DataTables'
 * `recordsFiltered` / `recordsTotal`. The count that is present and valid
 * first wins; a malformed count is ignored (unknown total), not fatal.
 */
export const searchEnvelopeSchema = z.union([
  z.array(z.unknown()).transform((list) => ({ list, total: undefined as number | undefined })),
  z
    .looseObject({
      data: z.array(z.unknown()),
      recordsFiltered: z.unknown().optional(),
      recordsTotal: z.unknown().optional(),
    })
    .transform((body) => {
      const total = [body.recordsFiltered, body.recordsTotal]
        .map((candidate) => countSchema.safeParse(candidate))
        .find((parsed) => parsed.success)
      return { list: body.data, total: total?.success ? total.data : undefined }
    }),
])

export const searchRowSchema = objectBodySchema

/** A tag as the API writes it in requests (`{ tag_name }`) or a plain string. */
export const tagItemSchema = z.union([z.string(), z.looseObject({ tag_name: z.string() })])

/** A row's tag list; a missing list is fine and means "no tags". */
export const rowTagsSchema = z
  .union([z.undefined(), z.literal(''), z.array(tagItemSchema)])
  .transform((value) =>
    (value === undefined || value === '' ? [] : value)
      .map((item) => (typeof item === 'string' ? item : item.tag_name).trim())
      .filter((name) => name !== ''),
  )

/** Strings and numbers become trimmed text; anything else, or blank, is "absent". */
export const textFieldSchema = z
  .union([z.string(), z.number().finite()])
  .transform((value) => String(value).trim())
  .transform((value) => (value === '' ? undefined : value))
  .catch(undefined)

/** POST /documentTags candidate shapes (assumption A-15). */
export const tagsResponseSchema = z.union([
  z.array(tagItemSchema),
  z.looseObject({ data: z.array(tagItemSchema) }).transform((body) => body.data),
])

/** A success body that may carry a human-readable `message` or `data` text. */
export const messageBodySchema = z.looseObject({
  message: z.unknown().optional(),
  data: z.unknown().optional(),
})

/** First non-blank string among the candidates, trimmed. */
export function firstText(...candidates: unknown[]): string | undefined {
  const text = candidates.find((v): v is string => typeof v === 'string' && v.trim() !== '')
  return text?.trim()
}

/** A token string, however it was located. */
export const tokenSchema = z.string().trim().min(1)
