import { searchRequestSchema, type SearchRequest } from '@/schemas/api/search'
import type { SearchFormValues } from '@/schemas/search'
import { formatApiDate } from '@/utils/date'
import { pageToStart } from '@/utils/pagination'

/**
 * Maps the applied filters plus the paging position to the API request.
 * `start` is a row offset: page 3 of 25 rows is `start: 50, length: 25`.
 */
export function buildSearchRequest(
  filters: SearchFormValues,
  page: number,
  pageSize: number,
): SearchRequest {
  return searchRequestSchema.parse({
    major_head: filters.majorHead,
    minor_head: filters.minorHead,
    from_date: filters.fromDate ? formatApiDate(filters.fromDate) : '',
    to_date: filters.toDate ? formatApiDate(filters.toDate) : '',
    tags: filters.tags.map((tag) => ({ tag_name: tag })),
    uploaded_by: '',
    start: pageToStart(page, pageSize),
    length: pageSize,
    filterId: '',
    search: { value: filters.query.trim() },
  })
}
