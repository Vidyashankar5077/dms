import { useVirtualizer } from '@tanstack/react-virtual'
import { Download, Eye, FileSearch, Loader2, MoreHorizontal } from 'lucide-react'
import { memo, useEffect, useRef } from 'react'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { RowCheckbox } from '@/components/common'
import { FileTypeBadge } from '@/components/documents/FileTypeBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { VIRTUALIZE_ABOVE } from '@/constants/search'
import { cn } from '@/lib/utils'
import { formatDocumentDate } from '@/utils/date'
import { fileKindFromName } from '@/utils/fileKind'

/**
 * Fixed row height. Rows never wrap (text truncates and the row clips), which is
 * what lets the list be windowed without measuring every row: position =
 * index × height, exactly. Keep it in sync with the `h-14` class below
 * (Tailwind spacing 14 = 3.5rem = 56px).
 */
export const ROW_HEIGHT_PX = 56

/** Rows rendered beyond the visible ones, so scrolling and Tab never meet a gap. */
const OVERSCAN_ROWS = 8

/** Height assumed before the scroll area has been measured (first paint, tests). */
const INITIAL_VIEWPORT_PX = 640

const VISIBLE_TAGS = 2
const NO_FILE_HINT = 'No file location is available for this document'

/**
 * One grid template per breakpoint, shared by the header and every row so the
 * columns line up. Columns appear only where they fit: category and date from
 * `md`, tags (and the uploader) from `xl` (the sidebar takes 15rem at `lg`).
 * The uploader column exists only when some row has one.
 */
// Two complete strings (not one overriding the other): Tailwind does not order same-variant utilities by position.
const GRID_BASE =
  'grid grid-cols-[2rem_minmax(0,1fr)_6rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem] md:grid-cols-[2.5rem_minmax(0,1fr)_11rem_6.5rem_6.5rem] xl:grid-cols-[2.5rem_minmax(0,1fr)_11rem_6.5rem_12rem_6.5rem]'
const GRID_WITH_UPLOADER =
  'grid grid-cols-[2rem_minmax(0,1fr)_6rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem] md:grid-cols-[2.5rem_minmax(0,1fr)_11rem_6.5rem_6.5rem] xl:grid-cols-[2.5rem_minmax(0,1fr)_11rem_6.5rem_12rem_7rem_6.5rem]'

interface DocumentResultsTableProps {
  rows: readonly DocumentRecord[]
  /** 1-based number of the first row (for "Select row N" labels). */
  firstRowNumber: number
  selectedKeys: ReadonlySet<string>
  /** MUST be referentially stable (useCallback) or every memoised row re-renders. */
  onToggleRow: (key: string, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  /** Keys of rows that have a file to preview or download. */
  accessibleKeys: ReadonlySet<string>
  /** Keys of rows whose file is being downloaded right now. */
  busyKeys: ReadonlySet<string>
  /** MUST be stable (useCallback), like `onToggleRow`. */
  onPreview: (key: string) => void
  onDownload: (key: string) => void
  /** Opens the document's details page. When omitted, the name is plain text. */
  onOpen?: (key: string) => void
  /** True while the next page loads and these rows are still the previous ones. */
  stale?: boolean
  /** Window the list above this many rows (default `VIRTUALIZE_ABOVE`; tests lower it). */
  virtualizeAbove?: number
}

/**
 * Results as an ARIA table made of divs (`role=table/row/cell`).
 *
 * Why not <table>: a window of absolutely positioned rows cannot live inside a
 * table's layout, and tables have no fixed row heights to compute offsets from.
 * The roles, `aria-rowcount` and `aria-rowindex` keep the semantics, so screen
 * readers still announce "row 4 of 1,001" even though only ~25 rows are in the
 * DOM.
 *
 * Above `virtualizeAbove` rows only the rows in view (plus overscan) are
 * mounted, inside a scroll area. Small pages render normally.
 */
export function DocumentResultsTable({
  rows,
  firstRowNumber,
  selectedKeys,
  onToggleRow,
  onToggleAll,
  accessibleKeys,
  busyKeys,
  onPreview,
  onDownload,
  onOpen,
  stale = false,
  virtualizeAbove = VIRTUALIZE_ABOVE,
}: DocumentResultsTableProps) {
  // Rows the server has not confirmed yet cannot be selected.
  const selectableCount = rows.filter((row) => !row.pending).length
  const selectedCount = rows.filter((row) => selectedKeys.has(row.key)).length
  const allSelected = selectableCount > 0 && selectedCount === selectableCount
  // Only show a column when this page has something to put in it.
  const showUploader = rows.some((row) => row.uploadedBy)
  const grid = showUploader ? GRID_WITH_UPLOADER : GRID_BASE

  const virtualized = rows.length > virtualizeAbove
  const scrollRef = useRef<HTMLDivElement>(null)
  // TanStack Virtual returns functions that cannot be memoised, which the React Compiler lint warns about.
  // This project does not use the React Compiler, and nothing memoised receives the virtualizer.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: virtualized ? rows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: OVERSCAN_ROWS,
    initialRect: { width: 0, height: INITIAL_VIEWPORT_PX },
  })

  // A different page is a different list: start at the top.
  const firstKey = rows[0]?.key
  useEffect(() => {
    if (virtualized) virtualizer.scrollToOffset(0)
  }, [firstKey, virtualized, virtualizer])

  const renderRow = (row: DocumentRecord, index: number, offsetPx?: number) => (
    <DocumentRow
      key={row.key}
      row={row}
      rowNumber={firstRowNumber + index}
      ariaRowIndex={index + 2}
      grid={grid}
      selected={selectedKeys.has(row.key)}
      showUploader={showUploader}
      canOpen={accessibleKeys.has(row.key)}
      busy={busyKeys.has(row.key)}
      offsetPx={offsetPx}
      onToggle={onToggleRow}
      onPreview={onPreview}
      onDownload={onDownload}
      onOpen={onOpen}
    />
  )

  const table = (
    <div
      role="table"
      aria-label="Search results"
      aria-rowcount={rows.length + 1}
      aria-busy={stale}
      className={cn('min-w-[17rem] text-[13px] transition-opacity', stale && 'opacity-60')}
    >
      <div role="rowgroup" className={cn(virtualized && 'sticky top-0 z-10 bg-card shadow-[0_1px_0_var(--border)]')}>
        <div
          role="row"
          aria-rowindex={1}
          className={cn(
            grid,
            'h-10 items-center gap-x-2 border-y bg-slate-50 px-2 text-xs font-semibold text-muted-foreground',
          )}
        >
          <div role="columnheader" className="pl-2">
            <RowCheckbox
              label="Select all rows on this page"
              checked={allSelected}
              indeterminate={selectedCount > 0 && !allSelected}
              onCheckedChange={onToggleAll}
            />
          </div>
          <div role="columnheader">Document Name</div>
          <div role="columnheader" className="hidden md:block">
            Category
          </div>
          <div role="columnheader" className="hidden md:block">
            Date
          </div>
          <div role="columnheader" className="hidden xl:block">
            Tags
          </div>
          {showUploader ? (
            <div role="columnheader" className="hidden xl:block">
              Uploaded By
            </div>
          ) : null}
          <div role="columnheader" className="pr-2 text-center">
            Actions
          </div>
        </div>
      </div>

      <div
        role="rowgroup"
        style={virtualized ? { height: virtualizer.getTotalSize(), position: 'relative' } : undefined}
      >
        {virtualized
          ? virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index]
              return row
                ? renderRow(row, item.index, item.start)
                : null
            })
          : rows.map((row, index) => renderRow(row, index))}
      </div>
    </div>
  )

  if (!virtualized) {
    // A narrow screen scrolls the table sideways rather than squashing it.
    return <div className="overflow-x-auto">{table}</div>
  }

  return (
    // The scroll area is focusable so keyboard users can scroll it with the arrow keys / PageUp / PageDown.
    <div
      ref={scrollRef}
      role="region"
      aria-label={`Search results, ${rows.length.toLocaleString()} rows, scrollable`}
      tabIndex={0}
      data-virtualized="true"
      className="max-h-[min(70vh,44rem)] overflow-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      {table}
    </div>
  )
}

interface DocumentRowProps {
  row: DocumentRecord
  rowNumber: number
  /** 1-based position in the whole table including the header row. */
  ariaRowIndex: number
  grid: string
  selected: boolean
  showUploader: boolean
  canOpen: boolean
  busy: boolean
  /** Vertical offset when the list is windowed (rows are absolutely positioned); undefined otherwise. */
  offsetPx: number | undefined
  onToggle: (key: string, checked: boolean) => void
  onPreview: (key: string) => void
  onDownload: (key: string) => void
  onOpen: ((key: string) => void) | undefined
}

const DocumentRow = memo(function DocumentRow({
  row,
  rowNumber,
  ariaRowIndex,
  grid,
  selected,
  showUploader,
  canOpen,
  busy,
  offsetPx,
  onToggle,
  onPreview,
  onDownload,
  onOpen,
}: DocumentRowProps) {
  const title = row.fileName ?? row.remarks ?? 'Untitled document'
  const subtitle = row.fileName ? row.remarks : undefined
  const category = [row.majorHead, row.minorHead].filter(Boolean).join(' › ')
  const date = row.documentDate ? formatDocumentDate(row.documentDate) : undefined
  const pending = row.pending === true
  // Only an extension can say what a file is; with neither a name nor a URL the kind stays unknown.
  const kind = fileKindFromName(row.fileName) ?? fileKindFromName(row.fileUrl)
  // Built here from a number (not passed as an object) so a row whose offset did not change stays memoised.
  const style = offsetPx === undefined ? undefined : { position: 'absolute' as const, top: 0, left: 0, width: '100%', transform: `translateY(${offsetPx}px)` }

  return (
    <div
      role="row"
      aria-rowindex={ariaRowIndex}
      data-state={selected ? 'selected' : undefined}
      data-pending={pending ? 'true' : undefined}
      style={style}
      className={cn(
        grid,
        'h-14 items-center gap-x-2 overflow-hidden border-b px-2 transition-colors hover:bg-indigo-50/40 data-[state=selected]:bg-indigo-50/70',
        pending && 'bg-accent/40',
      )}
    >
      <div role="cell" className="pl-2">
        <RowCheckbox
          label={`Select row ${rowNumber}`}
          checked={selected}
          disabled={pending}
          onCheckedChange={(checked) => onToggle(row.key, checked)}
        />
      </div>

      <div role="cell" className="min-w-0">
        <div className="flex items-center gap-3">
          {/* The smallest phones need the width for the name and the three action buttons. */}
          <span className="max-[399px]:hidden">
            <FileTypeBadge kind={kind} />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium">
              {onOpen && !pending ? (
                <button
                  type="button"
                  className="truncate text-left outline-none hover:text-primary hover:underline focus-visible:underline"
                  title={`${title} – view details`}
                  onClick={() => onOpen(row.key)}
                >
                  {title}
                </button>
              ) : (
                <span className="truncate" title={title}>
                  {title}
                </span>
              )}
              {pending ? (
                <Badge variant="outline" className="shrink-0" title="Just added; waiting for the server to confirm it">
                  Syncing
                </Badge>
              ) : null}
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
      </div>

      <div role="cell" className="hidden min-w-0 md:block">
        {category ? <CategoryPill major={row.majorHead} text={category} /> : <Empty />}
      </div>
      <div role="cell" className="hidden whitespace-nowrap md:block">
        {date ?? <Empty />}
      </div>
      <div role="cell" className="hidden min-w-0 xl:block">
        <TagList tags={row.tags} />
      </div>
      {showUploader ? (
        <div role="cell" className="hidden min-w-0 truncate xl:block" title={row.uploadedBy}>
          {row.uploadedBy ?? <Empty />}
        </div>
      ) : null}
      <div role="cell" className="pr-1">
        <div className="flex justify-end gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Preview ${title}`}
            title={canOpen ? 'Preview' : NO_FILE_HINT}
            disabled={!canOpen}
            onClick={() => onPreview(row.key)}
          >
            <Eye aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Download ${title}`}
            title={canOpen ? 'Download' : NO_FILE_HINT}
            disabled={!canOpen || busy}
            onClick={() => onDownload(row.key)}
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${title}`} disabled={pending}>
                <MoreHorizontal aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onOpen ? (
                <DropdownMenuItem onSelect={() => onOpen(row.key)}>
                  <FileSearch aria-hidden="true" />
                  View details
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem disabled={!canOpen} onSelect={() => onPreview(row.key)}>
                <Eye aria-hidden="true" />
                Preview
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!canOpen || busy} onSelect={() => onDownload(row.key)}>
                <Download aria-hidden="true" />
                Download
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  )
})

function Empty() {
  return (
    <span className="text-muted-foreground" aria-label="Not available">
      —
    </span>
  )
}

/** Category as a tinted pill: indigo for Professional, green for Personal, neutral for anything else. */
function CategoryPill({ major, text }: { major: string | undefined; text: string }) {
  return (
    <span
      title={text}
      className={cn(
        'inline-block max-w-full truncate rounded-md px-2 py-0.5 align-middle text-xs font-medium',
        major === 'Professional' && 'bg-indigo-50 text-indigo-700',
        major === 'Personal' && 'bg-emerald-50 text-emerald-700',
        major !== 'Professional' && major !== 'Personal' && 'bg-muted text-foreground',
      )}
    >
      {text}
    </span>
  )
}

function TagList({ tags }: { tags: readonly string[] }) {
  if (tags.length === 0) return <Empty />
  const shown = tags.slice(0, VISIBLE_TAGS)
  const hidden = tags.slice(VISIBLE_TAGS)
  return (
    <ul className="flex flex-nowrap items-center gap-1 overflow-hidden" aria-label="Tags">
      {shown.map((tag) => (
        <li key={tag} className="min-w-0">
          <Badge variant="secondary" className="max-w-24 truncate bg-slate-100 font-normal text-slate-700">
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
