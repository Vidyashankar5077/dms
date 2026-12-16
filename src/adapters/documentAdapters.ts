import { parseResponse } from '@/schemas/api/parse'
import { firstText, messageBodySchema, objectBodySchema, tagsResponseSchema } from '@/schemas/api/responses'

/**
 * Response adapters for the upload and tag endpoints, validated with Zod.
 *
 * Neither success response has been observed (the Postman collection has no
 * saved responses and a login needs a registered number; see API docs, A-14
 * and A-19). So:
 *
 *  - `adaptSaveDocumentResponse` makes no claim about the body beyond "it is an
 *    object that the interceptor did not already reject as `status:false`".
 *  - `adaptTagsResponse` accepts a small, explicit set of CANDIDATE shapes and
 *    otherwise fails with the masked structure of what it received. A wrong
 *    guess therefore only disables suggestions (typed tags still work); it can
 *    never corrupt data.
 */

export interface SaveDocumentResult {
  /** Server-supplied text, when the success body contains any. */
  message: string | undefined
}

export function adaptSaveDocumentResponse(raw: unknown): SaveDocumentResult {
  parseResponse(objectBodySchema, raw, 'The server sent an unexpected response after the upload.')
  const body = messageBodySchema.parse(raw)
  return { message: firstText(body.message, body.data) }
}

/**
 * POST /documentTags. Verified against the live API (2026-12-16):
 * `{ status: true, data: [{ id: "2024", label: "2024" }, ...] }`, including one blank
 * `{ id: "", label: "" }` entry, which is dropped here. A bare array, plain strings and
 * `{ tag_name }` items are still accepted. See `tagsResponseSchema`.
 */
export function adaptTagsResponse(raw: unknown): string[] {
  const list = parseResponse(tagsResponseSchema, raw, 'Tag suggestions came back in an unrecognised format.')

  const names: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    const name = item.trim()
    const key = name.toLowerCase()
    if (name && !seen.has(key)) {
      seen.add(key)
      names.push(name)
    }
  }
  return names
}
