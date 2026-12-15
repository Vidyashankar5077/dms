import { BarChart3, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { MajorHead } from '@/constants/heads'
import { cn } from '@/lib/utils'
import { formatCount } from '@/utils/format'
import { searchPath } from '@/utils/searchLinks'
import type { CountSource } from './DashboardStatCard'

interface Slice {
  key: 'personal' | 'professional'
  label: MajorHead
  value: number
  /** CSS colour (a validated token) for the arc. */
  stroke: string
  dot: string
}

const RADIUS = 70
const STROKE = 26
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
/** Visible gap between the two arcs, in SVG user units. */
const GAP = 3

interface CategoryChartCardProps {
  personal: CountSource
  professional: CountSource
}

/**
 * Documents by category as a donut. It is drawn only from the two real counts;
 * if either is loading, failed or unreported it says so instead of drawing.
 * The legend lists every value, so the chart never relies on colour alone.
 */
export function CategoryChartCard({ personal, professional }: CategoryChartCardProps) {
  const [active, setActive] = useState<Slice['key'] | null>(null)
  const isPending = personal.isPending || professional.isPending
  const isError = personal.isError || professional.isError
  const personalValue = typeof personal.data === 'number' ? personal.data : undefined
  const professionalValue = typeof professional.data === 'number' ? professional.data : undefined

  return (
    <Card className="shadow-sm" data-testid="category-chart">
      <CardHeader>
        <CardTitle className="text-[15px] font-semibold">Documents by Category</CardTitle>
        <CardDescription className="text-xs">Personal and professional documents.</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 justify-center">
        {isPending ? (
          <div role="status" aria-label="Loading chart" className="flex flex-col items-center gap-5 py-2">
            <Skeleton className="size-48 rounded-full sm:size-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        ) : isError ? (
          <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm font-medium text-destructive">Could not load the category breakdown</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (personal.isError) void personal.refetch()
                if (professional.isError) void professional.refetch()
              }}
            >
              <RotateCcw aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : personalValue === undefined || professionalValue === undefined ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <BarChart3 className="size-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium">Category breakdown unavailable</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              The document service did not report a count per category, so no chart is drawn.
            </p>
          </div>
        ) : (
          <Donut
            slices={[
              { key: 'personal', label: 'Personal', value: personalValue, stroke: 'var(--chart-personal)', dot: 'bg-chart-personal' },
              { key: 'professional', label: 'Professional', value: professionalValue, stroke: 'var(--chart-professional)', dot: 'bg-chart-professional' },
            ]}
            active={active}
            onActive={setActive}
          />
        )}
      </CardContent>
    </Card>
  )
}

function Donut({
  slices,
  active,
  onActive,
}: {
  slices: Slice[]
  active: Slice['key'] | null
  onActive: (key: Slice['key'] | null) => void
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const shown = slices.find((s) => s.key === active)
  const summary = slices.map((s) => `${s.label} ${formatCount(s.value)}`).join(', ')

  if (total === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="flex size-48 items-center justify-center rounded-full border-14 border-muted sm:size-56">
          <div>
            <p className="text-2xl font-bold">0</p>
            <p className="text-xs text-muted-foreground">Documents</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">No documents to chart yet.</p>
      </div>
    )
  }

  // Arc lengths; a lone non-zero slice is a full ring with no gap.
  const visible = slices.filter((s) => s.value > 0)
  const gap = visible.length > 1 ? GAP : 0
  const arcs = visible.map((s, index) => {
    const before = visible.slice(0, index).reduce((sum, p) => sum + p.value, 0)
    const length = (s.value / total) * CIRCUMFERENCE
    return { slice: s, dash: Math.max(length - gap, 0.5), offset: (before / total) * CIRCUMFERENCE }
  })

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-center lg:flex-col xl:flex-row">
      <div className="relative size-48 shrink-0 sm:size-56">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label={`Documents by category: ${summary}`}>
          <circle cx="100" cy="100" r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-muted" />
          {arcs.map(({ slice, dash, offset: start }) => (
            <Link key={slice.key} to={searchPath({ majorHead: slice.label })} aria-label={`View ${slice.label} documents`}>
              <circle
                cx="100"
                cy="100"
                r={RADIUS}
                fill="none"
                stroke={slice.stroke}
                strokeWidth={active === slice.key ? STROKE + 4 : STROKE}
                strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
                strokeDashoffset={-start}
                className={cn('cursor-pointer transition-all', active && active !== slice.key && 'opacity-40')}
                onMouseEnter={() => onActive(slice.key)}
                onMouseLeave={() => onActive(null)}
              >
                <title>{`${slice.label}: ${formatCount(slice.value)} (${Math.round((slice.value / total) * 100)}%)`}</title>
              </circle>
            </Link>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatCount(shown?.value ?? total)}</p>
          <p className="text-xs text-muted-foreground">{shown ? shown.label : 'Documents'}</p>
        </div>
      </div>

      <ul className="w-full max-w-xs space-y-2.5 text-[13px]" aria-label="Category totals">
        {slices.map((s) => (
          <li key={s.key} onMouseEnter={() => onActive(s.key)} onMouseLeave={() => onActive(null)}>
            <Link
              to={searchPath({ majorHead: s.label })}
              className="flex items-center justify-between gap-3 rounded-md px-1.5 py-1 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`View ${s.label} documents`}
            >
              <span className="flex items-center gap-2">
                <span className={cn('size-2.5 rounded-full', s.dot)} aria-hidden="true" />
                {s.label}
              </span>
              <span className="tabular-nums text-muted-foreground">
                <span className="font-medium text-foreground">{formatCount(s.value)}</span> ({Math.round((s.value / total) * 100)}%)
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
