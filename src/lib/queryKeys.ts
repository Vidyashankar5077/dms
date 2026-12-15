/** Central TanStack Query key factory so invalidation targets stay consistent. */
export const queryKeys = {
  /** Everything derived from the document index (search results etc., Phase 4). */
  documents: {
    all: ['documents'] as const,
  },
  tags: {
    all: ['tags'] as const,
    search: (term: string) => ['tags', 'search', term] as const,
  },
}
