import { useQuery } from '@tanstack/react-query'
import { env } from '@/config/env'
import { checkAiAvailability, type AiFailure } from '@/services/naturalSearchService'

export type AiStatus = { state: 'checking' } | { state: 'ready' } | { state: 'unavailable'; reason: AiFailure }

/**
 * Whether the AI model can be used: the deployment must offer it (VITE_NL_SEARCH_LLM) AND the server
 * function must report a key. Checked once and re-checked every few minutes.
 */
export function useAiAvailability(): AiStatus {
  const query = useQuery({
    queryKey: ['ai-availability'],
    queryFn: ({ signal }) => checkAiAvailability(signal),
    enabled: env.nlSearchLlmEnabled,
    staleTime: 5 * 60_000,
    retry: false,
  })
  if (!env.nlSearchLlmEnabled) return { state: 'unavailable', reason: 'not-configured' }
  if (query.isPending) return { state: 'checking' }
  if (query.data?.available) return { state: 'ready' }
  return { state: 'unavailable', reason: query.data && !query.data.available ? query.data.reason : 'unavailable' }
}
