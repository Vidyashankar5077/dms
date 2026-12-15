import { cn } from '@/lib/utils'

interface ShareBarProps {
  /** 0–100, computed from real counts. */
  percent: number
  label: string
  barClassName: string
}

/** "41% of total" with a thin progress bar. */
export function ShareBar({ percent, label, barClassName }: ShareBarProps) {
  const clamped = Math.min(100, Math.max(0, percent))
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground tabular-nums">{Math.round(clamped)}%</span> {label}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped)}
        aria-label={label}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div className={cn('h-full rounded-full', barClassName)} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  )
}
