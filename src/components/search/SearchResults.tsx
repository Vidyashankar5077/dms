import type { UseQueryResult } from '@tanstack/react-query'
import { Download, FileSearch, Loader2, SearchX } from 'lucide-react'
import { useMemo } from 'react'
import type { SearchResultPage } from '@/adapters/searchAdapters'
import { ApiErrorAlert, EmptyState } from '@/components/common'
import { DocumentResultsTable } from '@/components/documents/DocumentResultsTable'
import { ResultsPagination } from '@/components/documents/ResultsPagination'
import { ResultsSkeleton } from '@/components/documents/ResultsSkeleton'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useRowSelection } from '@/hooks/useRowSelection'
import type { SearchRequest } from '@/schemas/api/search'
import { pageToStart } from '@/utils/pagination'
import { hasActiveFilters, type SearchState } from '@/utils/searchParams'

interface SearchResultsProps {
  state: SearchState
  search: UseQueryResult<SearchResultPage> & { request: SearchRequest }
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onClearFilters: () => void
}

export function SearchResults({
  state,
  search,
  onPageChange,
  onPageSizeChange,
  onClearFilters,
}: SearchResultsProps) {
  const { data, error, isError, isPending, isFetching, isPlaceholderData, refetch, request } = search
  const rows = useMemo(() => data?.rows ?? [], [data])
  const keys = useMemo(() => rows.map((row) => row.key), [rows])
  const { selected, toggle, toggleAll, clear } = useRowSelection(JSON.stringify(request), keys)

  const filtered = hasActiveFilters(state.filters)
  const total = data?.total

  return (
    <Card className="mt-6" aria-busy={isFetching}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Results
          {isFetching && !isPending ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating results" />
          ) : null}
        </CardTitle>
        <CardDescription aria-live="polite">{describeCount(search, state, total)}</CardDescription>
        <div className="col-start-2 row-span-2 row-start-1 flex items-center gap-2 self-start justify-self-end">
          {selected.size > 0 ? (
            <Button variant="ghost" size="sm" onClick={clear}>
              Clear selection ({selected.size})
            </Button>
          ) : null}
          {/* Download is wired in Phase 5 (needs the file URL from real rows). */}
          <Button variant="outline" disabled title="Available once downloads are connected">
            <Download aria-hidden="true" />
            <span className="hidden sm:inline">
              {selected.size > 0 ? `Download ${selected.size} as ZIP` : 'Download all as ZIP'}
            </span>
            <span className="sm:hidden">ZIP</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="px-0">
        {isPending ? (
          <ResultsSkeleton rows={Math.min(state.pageSize, 8)} />
        ) : isError && !data ? (
          <div className="space-y-4 px-6 py-6">
            <ApiErrorAlert error={error} title="Could not load documents" />
            <Button variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        ) : data && rows.length === 0 ? (
          <EmptyResults
            page={state.page}
            filtered={filtered}
            onClearFilters={onClearFilters}
            onFirstPage={() => onPageChange(1)}
          />
        ) : data ? (
          <>
            <DocumentResultsTable
              rows={rows}
              firstRowNumber={pageToStart(state.page, state.pageSize) + 1}
              selectedKeys={selected}
              onToggleRow={toggle}
              onToggleAll={toggleAll}
              stale={isPlaceholderData}
            />
            <ResultsPagination
              page={state.page}
              pageSize={state.pageSize}
              rowCount={rows.length}
              total={total}
              disabled={isPlaceholderData}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
            />
            {import.meta.env.DEV ? <DevResponseNotice data={data} /> : null}
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}

function describeCount(
  search: UseQueryResult<SearchResultPage>,
  state: SearchState,
  total: number | undefined,
): string {
  if (search.isPending) return 'Searching…'
  if (search.isError && !search.data) return 'The search did not complete.'
  const count = search.data?.rows.length ?? 0
  if (count === 0) return 'No documents to show.'
  if (total !== undefined) {
    return `${total.toLocaleString()} ${total === 1 ? 'document' : 'documents'} found`
  }
  return `Page ${state.page}`
}

function EmptyResults({
  page,
  filtered,
  onClearFilters,
  onFirstPage,
}: {
  page: number
  filtered: boolean
  onClearFilters: () => void
  onFirstPage: () => void
}) {
  if (page > 1) {
    return (
      <EmptyState
        icon={FileSearch}
        title="There is nothing on this page"
        description="The results ended before this page. Go back to the first page."
        action={<Button onClick={onFirstPage}>Go to first page</Button>}
      />
    )
  }
  if (filtered) {
    return (
      <EmptyState
        icon={SearchX}
        title="No documents match your filters"
        description="Try a different search term, remove a tag, or widen the date range."
        action={
          <Button variant="outline" onClick={onClearFilters}>
            Clear filters
          </Button>
        }
      />
    )
  }
  return (
    <EmptyState
      icon={FileSearch}
      title="No documents yet"
      description="Documents you upload will be listed here."
    />
  )
}

/**
 * Development aid only: what the (unverified) response contained that the
 * adapter does not map, as keys and types, never values. Paste this to
 * finish the adapter.
 */
function DevResponseNotice({ data }: { data: SearchResultPage }) {
  if (!data.sampleShape) return null
  return (
    <details className="mx-6 mt-4 rounded-md border border-dashed p-3 text-xs text-muted-foreground">
      <summary className="cursor-pointer font-medium">
        Developer: response structure ({data.unmappedKeys.length} unmapped field
        {data.unmappedKeys.length === 1 ? '' : 's'})
      </summary>
      <p className="mt-2">Not shown in the table: {data.unmappedKeys.join(', ') || 'none'}</p>
      <pre className="mt-2 max-h-56 overflow-auto rounded bg-muted p-2 text-foreground">{data.sampleShape}</pre>
    </details>
  )
}
