import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
  /** Shown in a tinted tile beside the title. */
  icon?: LucideIcon
  /** Decorative artwork on the right (md and up). Hidden from assistive technology by the caller. */
  illustration?: ReactNode
  /** Extra classes for the banner (e.g. `mb-0` when the page spaces its sections itself). */
  className?: string
}

/** Page banner: the same soft gradient surface as the dashboard welcome card. */
export function PageHeader({ title, description, actions, icon: Icon, illustration, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        'relative mb-5 overflow-hidden rounded-xl bg-linear-to-br from-white via-[oklch(0.97_0.02_268)] to-[oklch(0.94_0.045_270)] px-5 py-4 ring-1 ring-foreground/10 sm:px-6',
        illustration && 'sm:py-5',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-primary/10 blur-3xl"
      />
      {illustration ? (
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 600 140"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-3/5 md:block"
        >
          <path d="M0 140C90 40 210 6 330 38S520 96 600 22V140Z" fill="white" opacity="0.55" />
          <path d="M120 140C210 70 320 52 420 76S560 110 600 70V140Z" fill="#4f6bf0" opacity="0.06" />
        </svg>
      ) : null}
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          {Icon ? (
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15',
                illustration && 'size-12 bg-white shadow-sm shadow-indigo-500/10 sm:size-14 sm:rounded-2xl',
              )}
            >
              <Icon className={cn('size-5', illustration && 'sm:size-6')} aria-hidden="true" />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className={cn('truncate text-xl font-semibold tracking-tight text-foreground', illustration && 'sm:text-2xl')}>
              {title}
            </h1>
            {description ? <p className="mt-0.5 max-w-2xl text-[13px] text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        {illustration ? <div className="hidden shrink-0 md:block">{illustration}</div> : null}
      </div>
    </div>
  )
}
