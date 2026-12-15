import { FileText } from 'lucide-react'
import { memo } from 'react'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { RowCheckbox } from '@/components/common'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatDocumentDate } from '@/utils/date'

/**
 * Fixed row height. Rows never wrap (text truncates), which is what lets Phase 6
 * swap `rows.map` for a windowed list: with a constant height the virtualiser
 * needs no measuring. Keep it in sync with the `h-16` class below.
 */
export const ROW_HEIGHT_PX = 64

const VISIBLE_TAGS = 3

interface DocumentResultsTableProps {
  rows: readonly DocumentRecord[]
  /** 1-based number of the first row (for "Select row N" labels). */
  firstRowNumber: number
  selectedKeys: ReadonlySet<string>
  /** MUST be referentially stable (useCallback) or every memoised row re-renders. */
  onToggleRow: (key: string, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  /** True while the next page loads and these rows are still the previous ones. */
  stale?: boolean
}

export function DocumentResultsTable({
  rows,
  firstRowNumber,
  selectedKeys,
  onToggleRow,
  onToggleAll,
  stale = false,
}: DocumentResultsTableProps) {
  const selectedCount = rows.filter((row) => selectedKeys.has(row.key)).length
  const allSelected = rows.length > 0 && selectedCount === rows.length
  // Only show a column when this page has something to put in it.
  const showUploader = rows.some((row) => row.uploadedBy)

  return (
    <div className={cn('transition-opacity', stale && 'opacity-60')} aria-busy={stale}>
      <Table>
        <caption className="sr-only">Search results</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-10 pl-4">
              <RowCheckbox
                label="Select all rows on this page"
                checked={allSelected}
                indeterminate={selectedCount > 0 && !allSelected}
                onCheckedChange={onToggleAll}
              />
            </TableHead>
            <TableHead>Document</TableHead>
            <TableHead className="hidden md:table-cell">Category</TableHead>
            <TableHead className="hidden md:table-cell">Date</TableHead>
            <TableHead className="hidden lg:table-cell">Tags</TableHead>
            {showUploader ? <TableHead className="hidden xl:table-cell">Uploaded by</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <DocumentRow
              key={row.key}
              row={row}
              rowNumber={firstRowNumber + index}
              selected={selectedKeys.has(row.key)}
              showUploader={showUploader}
              onToggle={onToggleRow}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

interface DocumentRowProps {
  row: DocumentRecord
  rowNumber: number
  selected: boolean
  showUploader: boolean
  onToggle: (key: string, checked: boolean) => void
}

const DocumentRow = memo(function DocumentRow({
  row,
  rowNumber,
  selected,
  showUploader,
  onToggle,
}: DocumentRowProps) {
  const title = row.fileName ?? row.remarks ?? 'Untitled document'
  const subtitle = row.fileName ? row.remarks : undefined
  const category = [row.majorHead, row.minorHead].filter(Boolean).join(' › ')
  const date = row.documentDate ? formatDocumentDate(row.documentDate) : undefined

  return (
    <TableRow className="h-16" data-state={selected ? 'selected' : undefined}>
      <TableCell className="w-10 pl-4">
        <RowCheckbox
          label={`Select row ${rowNumber}`}
          checked={selected}
          onCheckedChange={(checked) => onToggle(row.key, checked)}
        />
      </TableCell>

      <TableCell className="max-w-0 min-w-48">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <FileText className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium" title={title}>
              {title}
            </p>
            {subtitle ? (
              <p className="truncate text-xs text-muted-foreground" title={subtitle}>
                {subtitle}
              </p>
            ) : null}
            {/* Narrow screens: the hidden columns collapse into one line. */}
            <p className="truncate text-xs text-muted-foreground md:hidden">
              {[category, date].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>
        </div>
      </TableCell>

      <TableCell className="hidden md:table-cell">
        {category ? <span className="whitespace-nowrap">{category}</span> : <Empty />}
      </TableCell>
      <TableCell className="hidden whitespace-nowrap md:table-cell">
        {date ?? <Empty />}
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <TagList tags={row.tags} />
      </TableCell>
      {showUploader ? (
        <TableCell className="hidden xl:table-cell">{row.uploadedBy ?? <Empty />}</TableCell>
      ) : null}
    </TableRow>
  )
})

function Empty() {
  return (
    <span className="text-muted-foreground" aria-label="Not available">
      —
    </span>
  )
}

function TagList({ tags }: { tags: readonly string[] }) {
  if (tags.length === 0) return <Empty />
  const shown = tags.slice(0, VISIBLE_TAGS)
  const hidden = tags.slice(VISIBLE_TAGS)
  return (
    <ul className="flex flex-nowrap items-center gap-1" aria-label="Tags">
      {shown.map((tag) => (
        <li key={tag}>
          <Badge variant="secondary" className="max-w-32 truncate">
            {tag}
          </Badge>
        </li>
      ))}
      {hidden.length > 0 ? (
        <li>
          <Badge variant="outline" title={hidden.join(', ')}>
            +{hidden.length}
          </Badge>
        </li>
      ) : null}
    </ul>
  )
}
