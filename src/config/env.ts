import { z } from 'zod'

/** Comma-separated list -> trimmed, de-duplicated (case-insensitive) values, or undefined when empty. */
const csvList = z
  .string()
  .optional()
  .transform((raw) => {
    if (!raw) return undefined
    const seen = new Set<string>()
    const items = raw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => {
        const key = item.toLowerCase()
        if (!item || seen.has(key)) return false
        seen.add(key)
        return true
      })
    return items.length > 0 ? items : undefined
  })

const envSchema = z.object({
  VITE_API_BASE_URL: z.url({
    error: 'VITE_API_BASE_URL must be a valid absolute URL (see .env.example).',
  }),
  /** Client-side upload size cap in MB. The server's own limit is unknown (assumption A-20). */
  VITE_MAX_UPLOAD_MB: z.coerce
    .number({ error: 'VITE_MAX_UPLOAD_MB must be a number.' })
    .positive()
    .max(1024)
    .default(10),
  /** Optional override of the sample Minor Head lists (there is no API for them). */
  VITE_MINOR_HEADS_PERSONAL: csvList,
  VITE_MINOR_HEADS_PROFESSIONAL: csvList,
})

const parsed = envSchema.safeParse(import.meta.env)

if (!parsed.success) {
  throw new Error(
    `Invalid environment configuration:\n${parsed.error.issues
      .map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
      .join('\n')}`,
  )
}

/** Validated, typed runtime configuration. The only place env vars are read. */
export const env = {
  apiBaseUrl: parsed.data.VITE_API_BASE_URL.replace(/\/+$/, ''),
  maxUploadBytes: Math.round(parsed.data.VITE_MAX_UPLOAD_MB * 1024 * 1024),
  minorHeadOverrides: {
    Personal: parsed.data.VITE_MINOR_HEADS_PERSONAL,
    Professional: parsed.data.VITE_MINOR_HEADS_PROFESSIONAL,
  },
} as const
