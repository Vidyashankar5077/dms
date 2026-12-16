import { env } from '@/config/env'
import { parseResponse } from '@/schemas/api/parse'
import { firstText, messageBodySchema, objectBodySchema, tokenSchema } from '@/schemas/api/responses'
import { isRecord } from '@/utils/shape'

/**
 * Response adapters for the two authentication endpoints.
 *
 * Verified on the live API (2026-12-15 and, with a registered number, 2026-12-16):
 *   - failures are HTTP 200 + `{ status: false, data | message: string }`
 *     (handled centrally by the Axios interceptor, so they never reach here)
 *   - generateOTP success: `{ status: true, data: "OTP Sent on SMS and WhatsApp" }`
 *   - validateOTP success: `{ status: true, data: { token, user_id, user_name, roles } }`
 *
 * See API_INTEGRATION_DOCUMENTATION.md §17.
 */

export interface GenerateOtpResult {
  /** Server-supplied text, when the success body contains any. */
  message: string | undefined
}

/**
 * A generateOTP response that reaches this function (i.e. is not a `status: false`
 * failure) means the OTP was sent. The server's text is passed on for display.
 */
export function adaptGenerateOtpResponse(raw: unknown): GenerateOtpResult {
  parseResponse(objectBodySchema, raw, 'The server sent an unexpected response when requesting the OTP.')
  const body = messageBodySchema.parse(raw)
  return { message: firstText(body.message, body.data) }
}

/**
 * Path (list of keys) to the token inside the validateOTP success body.
 * `data.token` by default, verified against the live API on 2026-12-16:
 * `{ status: true, data: { token, user_id, user_name, roles } }`. Configurable through
 * `VITE_VALIDATE_OTP_TOKEN_PATH` for another backend.
 */
export const VALIDATE_OTP_TOKEN_PATH: readonly string[] = env.validateOtpTokenPath

/** Shown when the OTP was accepted but no token came back; the OTP is usually used up by then. */
export const MISSING_TOKEN_MESSAGE =
  'The OTP was accepted, but the server did not send a sign-in token, so you could not be signed in. Request a new OTP and try again. If this keeps happening, contact support.'

/** Reads the value stored under `key` next to the token; blank or unusable values become `undefined`. */
function readSibling(raw: unknown, tokenPath: readonly string[], key: string): string | undefined {
  let cursor: unknown = raw
  for (const step of tokenPath.slice(0, -1)) {
    cursor = isRecord(cursor) ? cursor[step] : undefined
  }
  const value = isRecord(cursor) ? cursor[key] : undefined
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  return undefined
}

export interface ValidateOtpResult {
  token: string
  /** The server's `user_id` (sent back as `user_id` on upload). Absent if the body has none. */
  userId: string | undefined
  /** The server's `user_name`, for display. Absent if the body has none. */
  userName: string | undefined
}

export function adaptValidateOtpResponse(
  raw: unknown,
  /** Overridable for tests; production code always uses the configured path. */
  tokenPath: readonly string[] = VALIDATE_OTP_TOKEN_PATH,
): ValidateOtpResult {
  let cursor: unknown = raw
  for (const key of tokenPath) {
    cursor = isRecord(cursor) ? cursor[key] : undefined
  }
  // A token must be a non-blank string; the check also covers a path that leads nowhere.
  // The error carries only the masked structure of the body, never the values.
  const token = parseResponse(tokenSchema, cursor, MISSING_TOKEN_MESSAGE, raw)
  // `user_id` / `user_name` sit next to the token. They are optional: a body without them
  // still signs the user in (the upload then falls back to the mobile number).
  return {
    token,
    userId: readSibling(raw, tokenPath, 'user_id'),
    userName: readSibling(raw, tokenPath, 'user_name'),
  }
}
