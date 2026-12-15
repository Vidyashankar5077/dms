import type { UseQueryResult } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { Download, FileSearch, FileText, Loader2, MoreVertical, RefreshCw, SearchX, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiErrorAlert, ConfirmDialog, EmptyState } from '@/components/common'
import { CachedResultsBanner } from '@/components/documents/CachedResultsBanner'
import { DocumentPreviewDialog } from '@/components/documents/DocumentPreviewDialog'
import { DocumentResultsTable } from '@/components/documents/DocumentResultsTable'
import { FileAccessBanner } from '@/components/documents/FileAccessBanner'
import { ResultsPagination } from '@/components/documents/ResultsPagination'
import { ResultsSkeleton } from '@/components/documents/ResultsSkeleton'
import { ZipProgressDialog } from '@/components/documents/ZipProgressDialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { env } from '@/config/env'
import type { SearchQueryData } from '@/hooks/useDocumentSearch'
import { useOpenDocument } from '@/hooks/useOpenDocument'
import { useRowSelection } from '@/hooks/useRowSelection'
import { useZipDownload, zipBaseName } from '@/hooks/useZipDownload'
import { queryKeys } from '@/lib/queryKeys'
import { PRIMARY_GRADIENT } from '@/lib/styles'
import type { SearchRequest } from '@/schemas/api/search'
import { FileAccessError } from '@/services/fileErrors'
import { loadFile, saveBlob } from '@/services/fileService'
import { getFileSource, isAccessible, resolveFileUrl, sourceCacheKey, type FileSource } from '@/services/fileSource'
import { collectAllResults } from '@/services/searchAll'
import { pageToStart } from '@/utils/pagination'
import { hasActiveFilters, type SearchState } from '@/utils/searchParams'

/** Above this many files, ask before starting a ZIP (it downloads them all). */
const ZIP_CONFIRM_THRESHOLD = 200

interface SearchResultsProps {
  state: SearchState
  search: UseQueryResult<SearchQueryData> & { request: SearchRequest }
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
  // Optimistic rows (an upload the server has not confirmed) cannot be selected.
  const keys = useMemo(() => rows.filter((row) => !row.pending).map((row) => row.key), [rows])
  const { selected, toggle, toggleAll, clear } = useRowSelection(JSON.stringify(request), keys)
  const queryClient = useQueryClient()

  const [demoOn, setDemoOn] = useState(false)
  const [previewKey, setPreviewKey] = useState<string | null>(null)
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [confirmZip, setConfirmZip] = useState<ZipMode | null>(null)
  const zip = useZipDownload()
  const openDocument = useOpenDocument()

  const sourceOf = useCallback(
    (row: Parameters<typeof getFileSource>[0]): FileSource => getFileSource(row, { demoEnabled: demoOn }),
    [demoOn],
  )
  const sources = useMemo(() => new Map(rows.map((row) => [row.key, sourceOf(row)])), [rows, sourceOf])
  const accessibleKeys = useMemo(
    () => new Set(rows.filter((row) => isAccessible(sources.get(row.key) as FileSource)).map((row) => row.key)),
    [rows, sources],
  )
  const withoutRealFile = rows.filter((row) => !resolveFileUrl(row.fileUrl, env.fileBaseUrl).ok).length

  const filtered = hasActiveFilters(state.filters)
  const total = data?.total

  // Tell the user when saved results have been replaced by live ones.
  const source = data?.source
  const previousSource = useRef(source)
  useEffect(() => {
    if (previousSource.current === 'cache' && source === 'network') {
      toast.success('Back online', { description: 'The results were refreshed.' })
    }
    previousSource.current = source
  }, [source])

  // --- single download / preview ------------------------------------------
  const downloadKey = useCallback(
    async (key: string) => {
      const source = sources.get(key)
      if (!source || !isAccessible(source)) return
      setBusyKeys((prev) => new Set(prev).add(key))
      try {
        const file = await queryClient.fetchQuery({
          queryKey: queryKeys.files.one(sourceCacheKey(source)),
          queryFn: ({ signal }) => loadFile(source, signal),
          staleTime: Infinity,
          gcTime: 2 * 60_000,
          // A missing or refused file fails the same way again.
          retry: false,
        })
        saveBlob(file.blob, file.fileName)
        toast.success(`Downloaded ${file.fileName}`, {
          description: source.kind === 'demo' ? 'Demo file: generated in your browser.' : undefined,
        })
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'The file could not be downloaded.'
        toast.error('Download failed', {
          description: message,
          // A blocked cross-origin read still lets the browser open the address itself.
          action:
            source.kind === 'remote' && cause instanceof FileAccessError && cause.kind === 'network'
              ? { label: 'Open file', onClick: () => window.open(source.url, '_blank', 'noopener,noreferrer') }
              : undefined,
        })
      } finally {
        setBusyKeys((prev) => {
          const next = new Set(prev)
          next.delete(key)
          return next
        })
      }
    },
    [queryClient, sources],
  )
  const openPreview = useCallback((key: string) => setPreviewKey(key), [])
  const openDetails = useCallback(
    (key: string) => {
      const row = rows.find((r) => r.key === key)
      if (row) openDocument(row)
    },
    [rows, openDocument],
  )

  const previewIndex = previewKey ? rows.findIndex((row) => row.key === previewKey) : -1
  const previewRow = previewIndex >= 0 ? (rows[previewIndex] ?? null) : null
  const stepPreview = (delta: number) => {
    const next = rows[previewIndex + delta]
    if (next) setPreviewKey(next.key)
  }

  // --- ZIP ------------------------------------------------------------------
  const selectedCount = selected.size
  const allCount = total ?? rows.length
  const zipTargetCount = (mode: ZipMode) => (mode === 'selected' ? selectedCount : allCount)

  /** 'selected': the ticked rows of this page. 'all': every document matching the filters (fetched page by page). */
  const runZip = (mode: ZipMode) => {
    if (mode === 'selected') {
      const chosen = rows.filter((row) => selected.has(row.key))
      void zip.start({
        baseName: zipBaseName('selected-documents'),
        collect: async () => ({ rows: chosen, truncated: false }),
        getSource: sourceOf,
      })
    } else {
      void zip.start({
        baseName: zipBaseName('documents'),
        collect: (signal, onProgress) => collectAllResults(state.filters, { signal, onProgress }),
        getSource: sourceOf,
      })
    }
  }
  const requestZip = (mode: ZipMode) => (zipTargetCount(mode) > ZIP_CONFIRM_THRESHOLD ? setConfirmZip(mode) : runZip(mode))

  return (
    <section
      aria-labelledby="results-title"
      aria-busy={isFetching}
      className="rounded-xl bg-card shadow-sm ring-1 ring-foreground/10"
    >
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="results-title" className="flex items-center gap-2 text-base font-semibold tracking-tight">
              Search Results
              {isFetching && !isPending ? (
                <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating results" />
              ) : null}
            </h2>
            <p className="text-[13px] text-muted-foreground" aria-live="polite">
              {describeCount(search, state, total)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 ? (
            <span className="inline-flex h-7 items-center gap-1 rounded-full bg-indigo-100 pr-1 pl-3 text-xs font-medium text-indigo-700">
              {selectedCount.toLocaleString()} selected
              <button
                type="button"
                onClick={clear}
                aria-label={`Clear selection (${selectedCount})`}
                className="flex size-5 items-center justify-center rounded-full outline-none hover:bg-indigo-200 focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ) : null}
          <Button
            variant="outline"
            onClick={() => requestZip('selected')}
            disabled={zip.isRunning || selectedCount === 0}
            title={selectedCount === 0 ? 'Tick one or more rows first' : undefined}
          >
            <Download aria-hidden="true" />
            Download Selected (ZIP)
          </Button>
          <Button
            className={PRIMARY_GRADIENT}
            onClick={() => requestZip('all')}
            disabled={zip.isRunning || rows.length === 0}
            title={rows.length === 0 ? 'There is nothing to download' : 'Every document matching the filters'}
          >
            <Download aria-hidden="true" />
            Download All (ZIP)
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More result actions">
                <MoreVertical aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void refetch()}>
                <RefreshCw aria-hidden="true" />
                Refresh results
              </DropdownMenuItem>
              <DropdownMenuItem disabled={selectedCount === 0} onSelect={clear}>
                <X aria-hidden="true" />
                Clear selection
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div>
        {data && rows.length > 0 ? (
          <FileAccessBanner
            withoutFile={withoutRealFile}
            total={rows.length}
            demoAvailable={env.demoFilesEnabled}
            demoOn={demoOn}
            onToggleDemo={() => setDemoOn((on) => !on)}
          />
        ) : null}

        {data?.source === 'cache' ? (
          <CachedResultsBanner cachedAt={data.cachedAt} retrying={isFetching} onRetry={() => void refetch()} />
        ) : null}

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
              accessibleKeys={accessibleKeys}
              busyKeys={busyKeys}
              onPreview={openPreview}
              onDownload={downloadKey}
              onOpen={openDetails}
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
          </>
        ) : null}
      </div>

      <DocumentPreviewDialog
        row={previewRow}
        source={previewRow ? (sources.get(previewRow.key) ?? null) : null}
        position={previewRow ? { index: previewIndex + 1, count: rows.length } : null}
        onClose={() => setPreviewKey(null)}
        onPrevious={() => stepPreview(-1)}
        onNext={() => stepPreview(1)}
        onDownload={() => previewRow && void downloadKey(previewRow.key)}
        downloading={previewRow ? busyKeys.has(previewRow.key) : false}
      />

      <ConfirmDialog
        open={confirmZip !== null}
        onOpenChange={(open) => !open && setConfirmZip(null)}
        title={`Download ${zipTargetCount(confirmZip ?? 'all').toLocaleString()} files as one ZIP?`}
        description="Every file is downloaded and compressed in the background. This can take a while and uses memory; you can cancel at any time."
        confirmLabel="Create ZIP"
        onConfirm={() => confirmZip && runZip(confirmZip)}
      />

      <ZipProgressDialog state={zip.state} onCancel={zip.cancel} onClose={zip.dismiss} />
    </section>
  )
}

type ZipMode = 'selected' | 'all'

function describeCount(
  search: UseQueryResult<SearchQueryData>,
  state: SearchState,
  total: number | undefined,
): string {
  if (search.isPending) return 'Searching…'
  if (search.isError && !search.data) return 'The search did not complete.'
  const count = search.data?.rows.length ?? 0
  if (count === 0) return 'No documents to show.'
  if (total !== undefined) {
    return `${total.toLocaleString()} ${total === 1 ? 'document' : 'documents'} found${search.data?.source === 'cache' ? ' (saved copy)' : ''}`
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
            Clear Filters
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
