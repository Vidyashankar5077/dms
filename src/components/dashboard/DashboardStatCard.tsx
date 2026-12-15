import type { LucideIcon } from 'lucide-react'
import { RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { formatCount } from '@/utils/format'

export type StatTone = 'blue' | 'green' | 'violet' | 'sky'

const TONES: Record<StatTone, { icon: string; card: string }> = {
  blue: { icon: 'bg-primary/10 text-primary', card: 'to-primary/5' },
  green: { icon: 'bg-emerald-500/10 text-emerald-600', card: 'to-emerald-500/5' },
  violet: { icon: 'bg-chart-personal/10 text-chart-personal', card: 'to-chart-personal/5' },
  sky: { icon: 'bg-chart-professional/15 text-sky-600', card: 'to-chart-professional/10' },
}

/** The slice of a TanStack query this card needs. */
export interface CountSource {
  isPending: boolean
  isError: boolean
  /** `null` = the server reported no total. */
  data: number | null | undefined
  refetch: () => unknown
}

interface DashboardStatCardProps {
  label: string
  icon: LucideIcon
  tone: StatTone
  source: CountSource
  /** Shown under the number once it is known (e.g. a share-of-total bar). */
  footer?: ReactNode
  /** Always shown under the label, so a figure's meaning is never ambiguous. */
  caption?: string
  /** Where clicking the card goes (the matching document list). */
  to?: string
}

/**
 * One headline figure with all four data states: loading, loaded, unavailable
 * (server gave no number) and error (request failed, with retry).
 */
export function DashboardStatCard({ label, icon: Icon, tone, source, footer, caption, to }: DashboardStatCardProps) {
  const styles = TONES[tone]
  const value = typeof source.data === 'number' ? source.data : undefined

  return (
    <Card className={cn(
        'relative bg-linear-to-br from-card shadow-sm [--card-spacing:--spacing(4)]',
        to && 'transition-shadow hover:shadow-md hover:ring-primary/30',
        styles.card,
      )} data-testid={`stat-${label}`}>
      <CardContent className="gap-0">
        <div className="flex items-start gap-3">
          <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', styles.icon)}>
            <Icon className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-foreground">
              {to ? (
                <Link
                  to={to}
                  className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  aria-label={`View ${label.toLowerCase()} documents`}
                >
                  {label}
                </Link>
              ) : (
                label
              )}
            </p>
            {source.isPending ? (
              <div role="status" aria-label={`Loading ${label}`} className="mt-1.5 space-y-1.5">
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3 w-24" />
              </div>
            ) : source.isError ? (
              <div role="alert" className="mt-1 space-y-1.5">
                <p className="text-[13px] font-medium text-destructive">Could not load</p>
                <Button type="button" variant="outline" size="xs" className="relative z-10" onClick={() => void source.refetch()}>
                  <RotateCcw aria-hidden="true" />
                  Retry
                </Button>
              </div>
            ) : value === undefined ? (
              <div className="mt-1">
                <p className="text-2xl font-semibold tracking-tight text-muted-foreground" aria-label="Unavailable">
                  —
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Not reported by the API</p>
              </div>
            ) : (
              <>
                <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{formatCount(value)}</p>
                {caption ? <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{caption}</p> : null}
              </>
            )}
          </div>
        </div>
        {value !== undefined && footer ? <div className="mt-3">{footer}</div> : null}
      </CardContent>
    </Card>
  )
}
