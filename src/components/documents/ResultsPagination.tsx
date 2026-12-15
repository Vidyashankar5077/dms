import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PAGE_SIZES } from '@/constants/search'
import { getPageItems, getRange, totalPagesOf } from '@/utils/pagination'

interface ResultsPaginationProps {
  page: number
  pageSize: number
  /** Rows on the current page. */
  rowCount: number
  /** Total matches, or undefined when the server does not report it. */
  total: number | undefined
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  disabled?: boolean
}

/**
 * Server-side pagination controls.
 *
 * With a known total: first / previous / numbered pages / next / last.
 * Without one (the response does not say): previous / next only, where "next"
 * is offered while the page came back full, since a short page must be the last.
 */
export function ResultsPagination({
  page,
  pageSize,
  rowCount,
  total,
  onPageChange,
  onPageSizeChange,
  disabled = false,
}: ResultsPaginationProps) {
  const totalPages = total === undefined ? undefined : totalPagesOf(total, pageSize)
  const hasPrevious = page > 1
  const hasNext = totalPages === undefined ? rowCount >= pageSize : page < totalPages
  const { from, to } = getRange(page, pageSize, rowCount)

  const summary =
    rowCount === 0
      ? 'No rows on this page'
      : total === undefined
        ? `Showing ${from}–${to}`
        : `Showing ${from}–${to} of ${total.toLocaleString()}`

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
        <p aria-live="polite">{summary}</p>
        <div className="flex items-center gap-2">
          <label htmlFor="page-size" className="whitespace-nowrap">
            Rows per page
          </label>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => onPageSizeChange(Number(value))}
            disabled={disabled}
          >
            <SelectTrigger id="page-size" size="sm" className="w-22">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <nav aria-label="Pagination" className="flex items-center gap-1">
        {totalPages !== undefined ? (
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="First page"
            disabled={disabled || !hasPrevious}
            onClick={() => onPageChange(1)}
          >
            <ChevronsLeft aria-hidden="true" />
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous page"
          disabled={disabled || !hasPrevious}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>

        {totalPages !== undefined ? (
          <ol className="hidden items-center gap-1 sm:flex">
            {getPageItems(page, totalPages).map((item) =>
              typeof item === 'number' ? (
                <li key={item}>
                  <Button
                    variant={item === page ? 'default' : 'outline'}
                    size="sm"
                    className="min-w-8"
                    aria-label={`Page ${item}`}
                    aria-current={item === page ? 'page' : undefined}
                    disabled={disabled}
                    onClick={() => onPageChange(item)}
                  >
                    {item}
                  </Button>
                </li>
              ) : (
                <li key={item} aria-hidden="true" className="px-1 text-muted-foreground">
                  …
                </li>
              ),
            )}
          </ol>
        ) : null}
        <span className="px-2 text-sm text-muted-foreground sm:hidden">
          Page {page}
          {totalPages !== undefined ? ` of ${totalPages}` : ''}
        </span>
        {totalPages === undefined ? (
          <span className="hidden px-2 text-sm text-muted-foreground sm:inline">Page {page}</span>
        ) : null}

        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next page"
          disabled={disabled || !hasNext}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        {totalPages !== undefined ? (
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Last page"
            disabled={disabled || !hasNext}
            onClick={() => onPageChange(totalPages)}
          >
            <ChevronsRight aria-hidden="true" />
          </Button>
        ) : null}
      </nav>
    </div>
  )
}
