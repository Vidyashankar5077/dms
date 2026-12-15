import type { SearchRequest } from '@/schemas/api/search'

/** Central TanStack Query key factory so invalidation targets stay consistent. */
export const queryKeys = {
  /** Everything derived from the document index (search results etc., Phase 4). */
  documents: {
    all: ['documents'] as const,
    /** One page of results; the request body is the whole identity. */
    search: (request: SearchRequest) => ['documents', 'search', request] as const,
    /** Dashboard figures. Never `'search'` in position 1, so optimistic-upload patching skips them. */
    dashboardCount: (scope: string, period: string) => ['documents', 'dashboard', 'count', scope, period] as const,
    dashboardRecent: (limit: number) => ['documents', 'dashboard', 'recent', limit] as const,
  },
  /** Loaded document bytes (preview and single download). */
  files: {
    one: (sourceKey: string) => ['files', sourceKey] as const,
  },
  tags: {
    all: ['tags'] as const,
    search: (term: string) => ['tags', 'search', term] as const,
  },
}
