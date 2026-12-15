import { ArrowRight, Briefcase, FileText, FolderOpen, Search, Upload, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState, PageHeader, PreviewNotice, StatCard } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ROUTES } from '@/constants/routes'

const QUICK_ACTIONS = [
  {
    title: 'Upload a document',
    description: 'Add a PDF or image, assign a category and tag it for easy retrieval.',
    to: ROUTES.upload,
    icon: Upload,
    cta: 'Upload document',
  },
  {
    title: 'Search documents',
    description: 'Filter by category, tags and date range, then preview or download results.',
    to: ROUTES.search,
    icon: Search,
    cta: 'Search documents',
  },
] as const

const STATS = [
  { label: 'Total documents', icon: FolderOpen },
  { label: 'Uploaded this month', icon: FileText },
  { label: 'Personal', icon: UserRound },
  { label: 'Professional', icon: Briefcase },
] as const

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Upload, organise and retrieve your documents from one place."
      />

      <PreviewNotice phase="Phase 4">
        Document statistics are placeholders until search is connected to the backend.
      </PreviewNotice>

      <section aria-label="Quick actions" className="grid gap-4 md:grid-cols-2">
        {QUICK_ACTIONS.map(({ title, description, to, icon: Icon, cta }) => (
          <Card key={title}>
            <CardHeader>
              <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </div>
              <CardTitle>{title}</CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link to={to}>
                  {cta}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </section>

      <section aria-label="Statistics" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map(({ label, icon }) => (
          <StatCard key={label} label={label} value="—" hint="Not available yet" icon={icon} />
        ))}
      </section>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent documents</CardTitle>
          <CardDescription>The latest documents you have uploaded.</CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={FileText}
            title="No documents to show yet"
            description="Recent uploads will appear here once the document service is connected."
            action={
              <Button asChild variant="outline">
                <Link to={ROUTES.upload}>Upload your first document</Link>
              </Button>
            }
          />
        </CardContent>
      </Card>
    </>
  )
}
