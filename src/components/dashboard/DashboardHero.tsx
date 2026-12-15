import { DocumentIllustration } from '@/components/common/DocumentIllustration'

/** Welcome banner. No user name is shown because the session carries none. */
export function DashboardHero() {
  return (
    <section
      aria-labelledby="dashboard-hero-title"
      className="relative overflow-hidden rounded-2xl bg-linear-to-br from-white via-[oklch(0.97_0.02_268)] to-[oklch(0.93_0.05_270)] px-5 py-5 ring-1 ring-foreground/10 sm:px-7 sm:py-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -bottom-24 size-56 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative flex items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          <p className="text-[13px] font-medium text-primary">Welcome back</p>
          <h1
            id="dashboard-hero-title"
            className="mt-0.5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
          >
            Document Management System
          </h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Upload, organize, search and manage your documents efficiently.
          </p>
        </div>
        <DocumentIllustration className="hidden h-24 w-auto shrink-0 md:block lg:h-28" />
      </div>
    </section>
  )
}
