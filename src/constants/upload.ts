import { env } from '@/config/env'

/**
 * Client-side upload limits. These are conveniences for fast feedback; the
 * server's real limits are undocumented (assumption A-20), so a server-side
 * rejection must still be handled.
 */
export const UPLOAD_LIMITS = {
  maxFileBytes: env.maxUploadBytes,
  maxTags: 20,
  maxTagLength: 50,
  maxRemarksLength: 500,
} as const

/** Uploads can be slow; the default 30 s API timeout would abort large files. */
export const UPLOAD_TIMEOUT_MS = 120_000
