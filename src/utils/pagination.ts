/** Row offset for a 1-based page number. */
export function pageToStart(page: number, pageSize: number): number {
  return (Math.max(1, Math.floor(page)) - 1) * pageSize
}

export function totalPagesOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

export type PageItem = number | 'ellipsis-start' | 'ellipsis-end'

/**
 * Page buttons to show: always the first and last page, the current page and
 * its neighbours, with ellipses for the gaps. e.g. 1 … 4 5 6 … 20
 */
export function getPageItems(page: number, totalPages: number, siblings = 1): PageItem[] {
  if (totalPages <= 1) return [1]
  const first = 1
  const last = totalPages
  const start = Math.max(first + 1, page - siblings)
  const end = Math.min(last - 1, page + siblings)

  const items: PageItem[] = [first]
  if (start > first + 1) items.push('ellipsis-start')
  for (let p = start; p <= end; p += 1) items.push(p)
  if (end < last - 1) items.push('ellipsis-end')
  items.push(last)
  return items
}

export interface RangeInfo {
  /** 1-based number of the first row on the page; 0 when the page is empty. */
  from: number
  to: number
}

export function getRange(page: number, pageSize: number, rowCount: number): RangeInfo {
  if (rowCount === 0) return { from: 0, to: 0 }
  const from = pageToStart(page, pageSize) + 1
  return { from, to: from + rowCount - 1 }
}
