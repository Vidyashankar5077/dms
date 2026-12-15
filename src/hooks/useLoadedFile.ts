import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/queryKeys'
import { loadFile } from '@/services/fileService'
import { isAccessible, sourceCacheKey, type FileSource } from '@/services/fileSource'

/**
 * The bytes behind a source, shared by preview and single download so opening
 * a document and then downloading it reads the file once. Kept only briefly
 * after the last user: documents can be large.
 */
export function useLoadedFile(source: FileSource | null) {
  return useQuery({
    queryKey: queryKeys.files.one(source ? sourceCacheKey(source) : 'none'),
    queryFn: ({ signal }) => loadFile(source as FileSource, signal),
    enabled: source !== null && isAccessible(source),
    staleTime: Infinity,
    gcTime: 2 * 60_000,
    retry: false,
  })
}
