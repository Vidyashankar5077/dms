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

/** Empty or whitespace-only values (e.g. `VITE_X=`) count as "not set". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())

/** Like `optional`, but an unset or blank value becomes `fallback`. */
const withDefault = <T extends z.ZodType>(schema: T, fallback: z.input<T>) =>
  z.preprocess((v) => (v === undefined || (typeof v === 'string' && v.trim() === '') ? fallback : v), schema)

/** Name of a top-level field in a search-result row. */
const rowFieldName = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_.-]{1,60}$/, 'must be a plain field name such as file_path')

const envSchema = z.object({
  /**
   * Where the token lives in the validateOTP success body, as a dot path.
   * Default `data.token`: verified against the live API on 2026-12-16. Override only for another backend.
   */
  VITE_VALIDATE_OTP_TOKEN_PATH: withDefault(
    z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/, "must be a dot path such as data.token"),
    'data.token',
  ),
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
  /**
   * Which field of a search row holds the document id / file name / file URL.
   * Defaults verified against the live API on 2026-12-16: `document_id` and `file_url`.
   * Real rows have no file-name field, so that one stays unmapped unless set.
   */
  VITE_SEARCH_ID_KEY: withDefault(rowFieldName, 'document_id'),
  VITE_SEARCH_FILE_NAME_KEY: optional(rowFieldName),
  VITE_SEARCH_FILE_URL_KEY: withDefault(rowFieldName, 'file_url'),
  /** Origin that relative file URLs are resolved against, if the API returns relative ones. */
  VITE_FILE_BASE_URL: optional(z.url({ error: 'VITE_FILE_BASE_URL must be a valid absolute URL.' })),
  /**
   * Offer an optional "Use AI" mode for natural-language search. It calls the same-origin Vercel
   * Function `/api/nl-search`, which holds the Groq key server-side. Off by default.
   */
  VITE_NL_SEARCH_LLM: z.enum(['true', 'false']).default('false'),
  /** Show the clearly labelled demo-files option when rows have no usable file URL (default on). */
  VITE_DEMO_FILES: z.enum(['true', 'false']).default('true'),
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
  validateOtpTokenPath: parsed.data.VITE_VALIDATE_OTP_TOKEN_PATH.split('.'),
  maxUploadBytes: Math.round(parsed.data.VITE_MAX_UPLOAD_MB * 1024 * 1024),
  minorHeadOverrides: {
    Personal: parsed.data.VITE_MINOR_HEADS_PERSONAL,
    Professional: parsed.data.VITE_MINOR_HEADS_PROFESSIONAL,
  },
  searchFieldKeys: {
    id: parsed.data.VITE_SEARCH_ID_KEY,
    fileName: parsed.data.VITE_SEARCH_FILE_NAME_KEY,
    fileUrl: parsed.data.VITE_SEARCH_FILE_URL_KEY,
  },
  fileBaseUrl: parsed.data.VITE_FILE_BASE_URL,
  nlSearchLlmEnabled: parsed.data.VITE_NL_SEARCH_LLM === 'true',
  demoFilesEnabled: parsed.data.VITE_DEMO_FILES === 'true',
} as const
