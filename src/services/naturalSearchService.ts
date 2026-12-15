import { env } from '@/config/env'
import { MAJOR_HEADS, MINOR_HEADS, type MajorHead } from '@/constants/heads'
import { SEARCH_LIMITS } from '@/constants/search'
import { describeFilters, parseNaturalQuery, NL_MAX_LENGTH, type Interpretation } from '@/lib/naturalQuery'
import { nlSearchRequestSchema, nlSearchResponseSchema } from '@/schemas/naturalQuery'
import { EMPTY_FILTERS } from '@/utils/searchParams'
import { format } from 'date-fns'
import { z } from 'zod'
import { fromUrlDate } from '@/utils/date'
import { getStoredToken } from './sessionPersistence'

export const NL_SEARCH_ENDPOINT = '/api/nl-search'
const AI_TIMEOUT_MS = 10_000

export type AiFailure = 'unavailable' | 'not-configured' | 'rate-limited' | 'failed'

const REASON: Record<AiFailure, string> = {
  unavailable: 'the AI service could not be reached',
  'not-configured': 'the AI service is not configured on this deployment',
  'rate-limited': 'the AI service is busy',
  failed: 'the AI service returned something unusable',
}

export class AiSearchError extends Error {
  readonly kind: AiFailure
  constructor(kind: AiFailure) {
    super(REASON[kind])
    this.name = 'AiSearchError'
    this.kind = kind
  }
}

/**
 * Asks the server-side function (which holds the Groq key) to interpret the sentence.
 * The browser never sees an LLM key and the answer is validated again here before use.
 */
export async function interpretWithAi(text: string, now: Date, signal?: AbortSignal): Promise<Interpretation> {
  const body = nlSearchRequestSchema.parse({
    query: text.trim().slice(0, NL_MAX_LENGTH),
    today: format(now, 'yyyy-MM-dd'),
    heads: { Personal: [...MINOR_HEADS.Personal], Professional: [...MINOR_HEADS.Professional] },
  })

  let response: Response
  try {
    response = await fetch(NL_SEARCH_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', token: getStoredToken() ?? '' },
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(AI_TIMEOUT_MS),
    })
  } catch {
    throw new AiSearchError('unavailable')
  }
  // On a deployment without the function (or in `vite dev`) the SPA fallback answers with HTML.
  if (response.status === 404 || response.status === 405) throw new AiSearchError('unavailable')
  if (response.status === 503) throw new AiSearchError('not-configured')
  if (response.status === 429) throw new AiSearchError('rate-limited')
  if (!response.ok) throw new AiSearchError('failed')

  let parsed
  try {
    parsed = nlSearchResponseSchema.parse(await response.json())
  } catch {
    // e.g. HTML from the SPA fallback, or an unexpected body.
    throw new AiSearchError('unavailable')
  }
  const f = parsed.filters

  // Never trust the function blindly either: names and categories must exist in this app's lists.
  let majorHead: MajorHead | '' = f.majorHead ?? ''
  let minorHead = ''
  if (f.minorHead) {
    const owner = MAJOR_HEADS.find((m) => MINOR_HEADS[m].some((h) => h.toLowerCase() === f.minorHead!.toLowerCase()))
    if (owner && (!majorHead || majorHead === owner)) {
      majorHead = owner
      minorHead = MINOR_HEADS[owner].find((h) => h.toLowerCase() === f.minorHead!.toLowerCase()) ?? ''
    }
  }
  let fromDate = fromUrlDate(f.fromDate)
  let toDate = fromUrlDate(f.toDate)
  if (fromDate && toDate && fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]

  const filters = {
    ...EMPTY_FILTERS,
    query: (f.text ?? '').slice(0, SEARCH_LIMITS.maxQueryLength),
    majorHead,
    minorHead,
    tags: f.tags.map((t) => t.trim()).filter(Boolean).slice(0, SEARCH_LIMITS.maxTags),
    fromDate,
    toDate,
  }
  const notes = ['Interpreted by an AI model; check the filters below before relying on the results.']
  if ((fromDate || toDate) && /\bupload/i.test(text)) {
    notes.push('Dates are matched against the document date: the API has no upload-date filter.')
  }
  return { filters, understood: describeFilters(filters), notes, source: 'ai' }
}

export type AiAvailability = { available: true } | { available: false; reason: AiFailure }

const availabilityBodySchema = z.object({ available: z.boolean() })

/**
 * Asks the server function whether AI mode can work at all (is a Groq key configured there). Only a
 * boolean comes back. This is what the badge on the AI Search panel reports, so it never claims
 * "available" for a deployment that has no key.
 */
export async function checkAiAvailability(signal?: AbortSignal): Promise<AiAvailability> {
  if (!env.nlSearchLlmEnabled) return { available: false, reason: 'not-configured' }
  let response: Response
  try {
    response = await fetch(NL_SEARCH_ENDPOINT, { method: 'GET', signal: signal ?? AbortSignal.timeout(AI_TIMEOUT_MS) })
  } catch {
    return { available: false, reason: 'unavailable' }
  }
  // Without the function (e.g. a static host) the SPA fallback answers 404/405 or with HTML.
  if (!response.ok) return { available: false, reason: 'unavailable' }
  try {
    const body = availabilityBodySchema.parse(await response.json())
    return body.available ? { available: true } : { available: false, reason: 'not-configured' }
  } catch {
    return { available: false, reason: 'unavailable' }
  }
}

export interface InterpretOptions {
  /** Try the AI function first (only when the deployment offers it). */
  useAi?: boolean
  now?: Date
  signal?: AbortSignal
}

/**
 * The natural-language entry point. With AI off, or when the AI function fails for any reason, the
 * built-in parser (chrono-node) answers and the user is told which one was used.
 */
export async function interpretQuery(text: string, options: InterpretOptions = {}): Promise<Interpretation> {
  const now = options.now ?? new Date()
  if (options.useAi && env.nlSearchLlmEnabled) {
    try {
      const ai = await interpretWithAi(text, now, options.signal)
      if (ai.understood.length > 0) return ai
      // The model found nothing usable (or only values this app does not have): try the built-in parser.
      const local = await parseNaturalQuery(text, now)
      return local.understood.length > 0
        ? { ...local, notes: ['The AI answer had no usable filters; the built-in parser was used instead.', ...local.notes] }
        : ai
    } catch (error) {
      if (options.signal?.aborted) throw error
      const local = await parseNaturalQuery(text, now)
      const kind = error instanceof AiSearchError ? error.kind : 'failed'
      return {
        ...local,
        aiUnavailableReason: REASON[kind],
        notes: [`AI mode was skipped because ${REASON[kind]}; the built-in parser was used instead.`, ...local.notes],
      }
    }
  }
  return parseNaturalQuery(text, now)
}
