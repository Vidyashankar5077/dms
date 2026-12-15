import { ArrowRight, CloudUpload, FileUp, FolderSearch, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants/routes'

/** The two primary entry points: upload (filled) and search (light). */
export function ActionCards() {
  return (
    <section aria-label="Quick actions" className="grid gap-3 lg:grid-cols-2">
      <div className="relative overflow-hidden rounded-xl bg-linear-to-br from-[oklch(0.56_0.2_266)] to-[oklch(0.42_0.21_270)] p-5 text-white shadow-md shadow-primary/20 transition-shadow hover:shadow-lg">
        <FileUp
          className="pointer-events-none absolute -right-3 -bottom-4 size-24 rotate-12 text-white/10"
          aria-hidden="true"
        />
        <div className="relative flex items-start gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
            <CloudUpload className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">Upload a Document</h2>
            <p className="mt-0.5 text-[13px] text-white/80">Add a PDF or image, assign category and tags.</p>
            <Button asChild size="sm" className="mt-3.5 bg-white text-primary shadow-sm hover:bg-white/90">
              <Link to={ROUTES.upload} className="after:absolute after:inset-0">
                Upload Document
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl bg-card p-5 shadow-sm ring-1 ring-foreground/10 transition-shadow hover:shadow-md hover:ring-primary/30">
        <FolderSearch
          className="pointer-events-none absolute -right-2 -bottom-4 size-24 text-primary/10"
          aria-hidden="true"
        />
        <div className="relative flex items-start gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-chart-personal/10 text-chart-personal">
            <Search className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">Search Documents</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">Filter by category, tags, date range and more.</p>
            <Button asChild variant="outline" size="sm" className="mt-3.5 bg-background">
              <Link to={ROUTES.search} className="after:absolute after:inset-0">
                Search Documents
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
