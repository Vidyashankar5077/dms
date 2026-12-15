import { ApiError } from '@/services/errors'
import { describeShapeJson, isRecord } from '@/utils/shape'

/**
 * Response adapters for the upload and tag endpoints.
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
  if (!isRecord(raw)) {
    throw new ApiError('unexpected-response', 'The server sent an unexpected response after the upload.', {
      details: describeShapeJson(raw),
    })
  }
  const text = [raw.message, raw.data].find((v): v is string => typeof v === 'string' && v.trim() !== '')
  return { message: text?.trim() }
}

/**
 * CANDIDATE shapes for POST /documentTags (UNVERIFIED, assumption A-15):
 *   - a top-level array, or the same array under `data`
 *   - items are plain strings, or objects with a string `tag_name`
 *     (`tag_name` is the key the same API uses for tags in requests).
 */
function extractTagList(raw: unknown): unknown[] | undefined {
  if (Array.isArray(raw)) return raw
  if (isRecord(raw) && Array.isArray(raw.data)) return raw.data
  return undefined
}

function tagNameOf(item: unknown): string | undefined {
  if (typeof item === 'string') return item
  if (isRecord(item) && typeof item.tag_name === 'string') return item.tag_name
  return undefined
}

export function adaptTagsResponse(raw: unknown): string[] {
  const list = extractTagList(raw)
  if (!list) {
    throw new ApiError('unexpected-response', 'Tag suggestions came back in an unrecognised format.', {
      details: describeShapeJson(raw),
    })
  }

  const names: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    const name = tagNameOf(item)?.trim()
    if (name === undefined) {
      throw new ApiError('unexpected-response', 'Tag suggestions contained an unrecognised item.', {
        details: describeShapeJson(list.slice(0, 1)),
      })
    }
    const key = name.toLowerCase()
    if (name && !seen.has(key)) {
      seen.add(key)
      names.push(name)
    }
  }
  return names
}
