import type { z } from 'zod'
import { ApiError } from '@/services/errors'
import { describeShapeJson } from '@/utils/shape'

/** `path: code` for the first few issues. Codes and paths only, never the received values. */
function summariseIssues(error: z.ZodError): string {
  const shown = error.issues.slice(0, 5).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)'
    return `${path}: ${issue.code}`
  })
  const more = error.issues.length - shown.length
  return shown.join('; ') + (more > 0 ? `; +${more} more` : '')
}

/**
 * Validates a response body against a Zod schema.
 *
 * On failure it throws `ApiError('unexpected-response')` whose `details` carry
 * the masked structure of the body (keys and types only) and the failing paths,
 * so a bad or changed backend response is reported safely instead of being
 * trusted, and never leaks tokens or document data.
 *
 * @param describe  the part of the body to show in `details` (defaults to all of it)
 */
export function parseResponse<S extends z.ZodType>(
  schema: S,
  raw: unknown,
  message: string,
  describe: unknown = raw,
): z.output<S> {
  const result = schema.safeParse(raw)
  if (result.success) return result.data
  throw new ApiError('unexpected-response', message, {
    details: `${describeShapeJson(describe)}\nProblems: ${summariseIssues(result.error)}`,
  })
}
