import { API_MAX_LENGTH } from '@/constants/search'
import {
  searchApiRequestSchema,
  searchRequestSchema,
  type SearchApiRequest,
  type SearchRequest,
} from '@/schemas/api/search'
import type { SearchFormValues } from '@/schemas/search'
import { formatSearchDate } from '@/utils/date'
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
    from_date: filters.fromDate ? formatSearchDate(filters.fromDate) : '',
    to_date: filters.toDate ? formatSearchDate(filters.toDate) : '',
    tags: filters.tags.map((tag) => ({ tag_name: tag })),
    // Empty unless the user typed an uploader in "More filters"; the key itself is the existing one.
    uploaded_by: filters.uploadedBy.trim(),
    start: pageToStart(page, pageSize),
    length: pageSize,
    filterId: '',
    search: { value: filters.query.trim() },
  })
}

/**
 * Splits one page request into HTTP requests of at most `API_MAX_LENGTH` rows,
 * consecutive and non-overlapping, each validated as an API payload. A page of
 * 1,000 rows is ten requests; the server's real `length` limit is unknown, so
 * no request ever asks for more than the modest, conventional maximum.
 */
export function splitSearchRequest(request: SearchRequest, maxLength = API_MAX_LENGTH): SearchApiRequest[] {
  const chunks: SearchApiRequest[] = []
  for (let offset = 0; offset < request.length; offset += maxLength) {
    chunks.push(
      searchApiRequestSchema.parse({
        ...request,
        start: request.start + offset,
        length: Math.min(maxLength, request.length - offset),
      }),
    )
  }
  return chunks
}
