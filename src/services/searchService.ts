import { adaptSearchResponse, type SearchResultPage } from '@/adapters/searchAdapters'
import type { SearchRequest } from '@/schemas/api/search'
import { apiClient } from './apiClient'

/** POST /searchDocumentEntry for one page of results. */
export async function searchDocuments(
  request: SearchRequest,
  signal?: AbortSignal,
): Promise<SearchResultPage> {
  const response = await apiClient.post<unknown>('/searchDocumentEntry', request, { signal })
  return adaptSearchResponse(response.data, request.start)
}
