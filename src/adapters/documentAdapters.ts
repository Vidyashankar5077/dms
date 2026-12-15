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
 * CANDIDATE shapes for POST /documentTags (UNVERIFIED, assumption A-15):
 *   - a top-level array, or the same array under `data`
 *   - items are plain strings, or objects with a string `tag_name`
 *     (`tag_name` is the key the same API uses for tags in requests).
 * See `tagsResponseSchema`.
 */
export function adaptTagsResponse(raw: unknown): string[] {
  const list = parseResponse(tagsResponseSchema, raw, 'Tag suggestions came back in an unrecognised format.')

  const names: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    const name = (typeof item === 'string' ? item : item.tag_name).trim()
    const key = name.toLowerCase()
    if (name && !seen.has(key)) {
      seen.add(key)
      names.push(name)
    }
  }
  return names
}
