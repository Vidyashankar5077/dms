import { Search } from 'lucide-react'
import { useRef } from 'react'
import { PageHeader } from '@/components/common'
import { NaturalLanguageSearch } from '@/components/search/NaturalLanguageSearch'
import { SearchFilters } from '@/components/search/SearchFilters'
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

  return (
    <>
      <PageHeader
        icon={Search}
        title="Search Documents"
        description="Find documents by category, tags and date, then preview or download them as individual files or a ZIP."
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
    </>
  )
}
