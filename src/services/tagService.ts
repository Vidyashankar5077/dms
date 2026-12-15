import { adaptTagsResponse } from '@/adapters/documentAdapters'
import { documentTagsRequestSchema } from '@/schemas/api/document'
import { apiClient } from './apiClient'

/**
 * POST /documentTags: existing tags matching `term`.
 * There is no endpoint for creating tags; new tags are saved by the backend as
 * part of `saveDocumentEntry`.
 */
export async function searchTags(term: string, signal?: AbortSignal): Promise<string[]> {
  const body = documentTagsRequestSchema.parse({ term })
  const response = await apiClient.post<unknown>('/documentTags', body, { signal })
  return adaptTagsResponse(response.data)
}
