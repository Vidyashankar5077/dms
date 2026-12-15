import { z } from 'zod'

const envSchema = z.object({
  VITE_API_BASE_URL: z.url({
    error: 'VITE_API_BASE_URL must be a valid absolute URL (see .env.example).',
  }),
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
} as const
