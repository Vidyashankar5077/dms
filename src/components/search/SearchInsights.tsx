import { format } from 'date-fns'
import { Clock, FileText, FolderOpen, Sparkles, Tag } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { computeInsights } from '@/lib/searchInsights'
import type { DocumentRecord } from '@/schemas/api/search'

interface SearchInsightsProps {
  rows: readonly DocumentRecord[]
  /** The server's match count, when it reports one. */
  total: number | undefined
  /** Whether more matches exist than the rows loaded (another page, or a full page with no total). */
  mayHaveMore: boolean
  /** True until the first results arrive. */
  loading: boolean
  /** The search failed and there is nothing to summarise. */
  failed: boolean
}

/**
 * Quick figures about the results on screen. Every number is counted from the loaded rows (the
 * document total is the server's own match count); the service has no analytics endpoint, so
 * nothing here is presented as a backend statistic, and the footnote says what was counted.
 */
export function SearchInsights({ rows, total, mayHaveMore, loading, failed }: SearchInsightsProps) {
  const insights = useMemo(() => computeInsights(rows, total, mayHaveMore), [rows, total, mayHaveMore])
  const empty = !loading && (failed || insights.sampleSize === 0)

  const scopeNote =
    insights.scope === 'page'
      ? `Categories, tags and latest date are counted from the ${insights.sampleSize.toLocaleString()} documents on this page, not all ${insights.documents.toLocaleString()} matches.`
      : `Counted from all ${insights.sampleSize.toLocaleString()} matching ${insights.sampleSize === 1 ? 'document' : 'documents'}.`

  return (
    <section
      aria-labelledby="insights-title"
      className="rounded-xl bg-linear-to-r from-[oklch(0.96_0.03_285)] via-[oklch(0.97_0.02_275)] to-white p-4 ring-1 ring-indigo-200/70 sm:p-5"
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
        <div className="flex items-center gap-3.5 xl:w-64 xl:shrink-0">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-100">
            <Sparkles className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="insights-title" className="text-base font-semibold tracking-tight">
              AI Insights
            </h2>
            <p className="text-[13px] text-muted-foreground">Quick insights from your search results.</p>
          </div>
        </div>

        <dl className="grid flex-1 grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
          <Stat
            icon={<FileText className="size-5" aria-hidden="true" />}
            label="Documents"
            loading={loading}
            value={empty ? '—' : insights.documents.toLocaleString()}
          />
          <Stat
            icon={<FolderOpen className="size-5" aria-hidden="true" />}
            label="Categories"
            loading={loading}
            value={empty ? '—' : insights.categories.length.toLocaleString()}
            title={insights.categories.join(', ') || undefined}
          />
          <Stat
            icon={<Tag className="size-5" aria-hidden="true" />}
            label="Unique Tags"
            loading={loading}
            value={empty ? '—' : insights.tags.length.toLocaleString()}
            title={insights.tags.slice(0, 20).join(', ') || undefined}
          />
          <Stat
            icon={<Clock className="size-5" aria-hidden="true" />}
            label="Latest Document"
            loading={loading}
            value={empty || !insights.latestDocumentDate ? '—' : format(insights.latestDocumentDate, 'd MMM yyyy')}
            title="The most recent document date (the service reports no upload time)"
          />
        </dl>
      </div>
      <p className="mt-3 text-xs text-muted-foreground" data-testid="insights-note">
        {loading
          ? 'Calculating from your results…'
          : empty
            ? 'No results to summarise yet.'
            : `${scopeNote} Calculated in your browser from your results; the document service reports no analytics.`}
      </p>
    </section>
  )
}

function Stat({
  icon,
  label,
  value,
  loading,
  title,
}: {
  icon: ReactNode
  label: string
  value: string
  loading: boolean
  title?: string
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/90 px-3.5 py-3 shadow-sm ring-1 ring-indigo-100" title={title}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">{icon}</span>
      {/* <dt> comes first in the DOM (valid and read in order); the value is shown above it. */}
      <div className="flex min-w-0 flex-col-reverse">
        <dt className="truncate text-xs text-muted-foreground">{label}</dt>
        <dd className="truncate text-lg leading-tight font-semibold tabular-nums">
          {loading ? <Skeleton className="h-5 w-12" /> : value}
        </dd>
      </div>
    </div>
  )
}
