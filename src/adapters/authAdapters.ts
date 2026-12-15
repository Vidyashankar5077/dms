import { env } from '@/config/env'
import { parseResponse } from '@/schemas/api/parse'
import { firstText, messageBodySchema, objectBodySchema, tokenSchema } from '@/schemas/api/responses'
import { ApiError } from '@/services/errors'
import { describeShapeJson, isRecord } from '@/utils/shape'

/**
 * Response adapters for the two authentication endpoints.
 *
 * What is VERIFIED (observed on the live API, 2026-12-15):
 *   - failures are HTTP 200 + `{ status: false, data | message: string }`
 *     (handled centrally by the Axios interceptor, so they never reach here)
 *
 * What is NOT verified (no registered number / OTP was available):
 *   - the SUCCESS body of generateOTP
 *   - the SUCCESS body of validateOTP, in particular where the token lives
 *
 * See API_INTEGRATION_DOCUMENTATION.md, assumptions A-1 and A-2.
 */

export interface GenerateOtpResult {
  /** Server-supplied text, when the success body contains any. */
  message: string | undefined
}

/**
 * ASSUMPTION A-2: a generateOTP response that reaches this function (i.e. is
 * not a `status: false` failure) means the OTP was requested. The success body
 * is not otherwise interpreted.
 */
export function adaptGenerateOtpResponse(raw: unknown): GenerateOtpResult {
  parseResponse(objectBodySchema, raw, 'The server sent an unexpected response when requesting the OTP.')
  const body = messageBodySchema.parse(raw)
  return { message: firstText(body.message, body.data) }
}

/**
 * Path (list of keys) to the token inside the validateOTP success body.
 *
 * `null` means "not verified yet". It must come from a REAL response, never from a
 * guess: set `VITE_VALIDATE_OTP_TOKEN_PATH` (e.g. `data.token`) once the real body has been
 * seen. While it is unset the adapter fails closed and reports the masked response
 * structure so the correct path can be confirmed from evidence.
 */
export const VALIDATE_OTP_TOKEN_PATH: readonly string[] | null = env.validateOtpTokenPath

export function adaptValidateOtpResponse(
  raw: unknown,
  /** Overridable for tests; production code always uses the verified constant. */
  tokenPath: readonly string[] | null = VALIDATE_OTP_TOKEN_PATH,
): { token: string } {
  if (tokenPath === null) {
    throw new ApiError(
      'unexpected-response',
      'The OTP was accepted, but the sign-in response format has not been verified yet, so you cannot be signed in.',
      { details: describeShapeJson(raw) },
    )
  }

  let cursor: unknown = raw
  for (const key of tokenPath) {
    cursor = isRecord(cursor) ? cursor[key] : undefined
  }
  // A token must be a non-blank string; the check also covers a path that leads nowhere.
  return { token: parseResponse(tokenSchema, cursor, 'The sign-in response did not contain a token.', raw) }
}
