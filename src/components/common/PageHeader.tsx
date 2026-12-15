import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
  /** Shown in a tinted tile beside the title. */
  icon?: LucideIcon
}

/** Page banner: the same soft gradient surface as the dashboard welcome card. */
export function PageHeader({ title, description, actions, icon: Icon }: PageHeaderProps) {
  return (
    <div className="relative mb-5 overflow-hidden rounded-xl bg-linear-to-br from-white via-[oklch(0.97_0.02_268)] to-[oklch(0.94_0.045_270)] px-5 py-4 ring-1 ring-foreground/10 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          {Icon ? (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
              <Icon className="size-5" aria-hidden="true" />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">{title}</h1>
            {description ? <p className="mt-0.5 max-w-2xl text-[13px] text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}
