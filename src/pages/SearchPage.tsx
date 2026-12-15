import { Search } from 'lucide-react'
import { useRef } from 'react'
import { PageHeader, SearchIllustration } from '@/components/common'
import { NaturalLanguageSearch } from '@/components/search/NaturalLanguageSearch'
import { SearchFilters } from '@/components/search/SearchFilters'
import { SearchInsights } from '@/components/search/SearchInsights'
import { SearchResults } from '@/components/search/SearchResults'
import { useDocumentSearch } from '@/hooks/useDocumentSearch'
import { useSearchState } from '@/hooks/useSearchState'
import type { SearchFormValues } from '@/schemas/search'
import { filtersKey } from '@/utils/searchParams'

export default function SearchPage() {
  const { state, applyFilters, setPage, setPageSize, clear } = useSearchState()
  const search = useDocumentSearch(state)
  const resultsRef = useRef<HTMLDivElement>(null)

  function handleSearch(values: SearchFormValues) {
    // Same filters on page 1: the URL would not change, so re-run the request instead.
    if (state.page === 1 && filtersKey(values) === filtersKey(state.filters)) {
      void search.refetch()
      return
    }
    applyFilters(values)
  }

  function handlePageChange(page: number) {
    setPage(page)
    resultsRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }

  const rows = search.data?.rows ?? []
  const total = search.data?.total
  // More matches than rows on screen: another page exists, or a full page came back with no total to say otherwise.
  const mayHaveMore = total === undefined ? rows.length >= state.pageSize : total > rows.length

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Search}
        title="Search Documents"
        description="Find, preview and download your documents using advanced filters or AI-powered search."
        illustration={<SearchIllustration className="-my-2 h-24 w-auto lg:h-28" />}
      />

      <NaturalLanguageSearch onApply={handleSearch} />

      <SearchFilters
        applied={state.filters}
        onSearch={handleSearch}
        onClear={clear}
        busy={search.isFetching && !search.isPlaceholderData}
      />

      <div ref={resultsRef} className="scroll-mt-20">
        <SearchResults
          state={state}
          search={search}
          onPageChange={handlePageChange}
          onPageSizeChange={setPageSize}
          onClearFilters={clear}
        />
      </div>

      <SearchInsights
        rows={rows}
        total={total}
        mayHaveMore={mayHaveMore}
        loading={search.isPending}
        failed={search.isError && !search.data}
      />
    </div>
  )
}
