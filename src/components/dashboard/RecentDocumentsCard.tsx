import { ArrowRight, FileImage, FileText, FileUp, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { EmptyState } from '@/components/common/EmptyState'
import { DocumentLink } from '@/components/documents/DocumentLink'
import { ErrorState } from '@/components/common/ErrorState'
import { TableSkeleton } from '@/components/common/LoadingState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MAJOR_HEADS } from '@/constants/heads'
import { ROUTES } from '@/constants/routes'
import { useOpenDocument } from '@/hooks/useOpenDocument'
import { getErrorMessage } from '@/services/errors'
import { cn } from '@/lib/utils'
import { formatDocumentDate } from '@/utils/date'
import { searchPath } from '@/utils/searchLinks'

interface RecentDocumentsCardProps {
  isPending: boolean
  error: unknown
  rows: readonly DocumentRecord[] | undefined
  limit: number
  onRetry: () => void
}

const VISIBLE_TAGS = 2

function iconFor(fileName: string | undefined): { Icon: LucideIcon; className: string } {
  const ext = fileName?.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return { Icon: FileText, className: 'bg-red-500/10 text-red-600' }
  if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
    return { Icon: FileImage, className: 'bg-primary/10 text-primary' }
  }
  return { Icon: FileText, className: 'bg-muted text-muted-foreground' }
}

function CategoryBadge({ major }: { major: string | undefined }) {
  if (!major) return <span className="text-muted-foreground" aria-label="Not available">—</span>
  const personal = major === 'Personal'
  const badge = (
    <Badge
      variant="outline"
      className={cn(
        'border-transparent',
        personal ? 'bg-chart-personal/10 text-chart-personal' : 'bg-primary/10 text-primary',
      )}
    >
      {major}
    </Badge>
  )
  const head = MAJOR_HEADS.find((h) => h === major)
  if (!head) return badge
  return (
    <Link
      to={searchPath({ majorHead: head })}
      onClick={(event) => event.stopPropagation()}
      title={`Search ${head} documents`}
      className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {badge}
    </Link>
  )
}

function Tags({ tags }: { tags: readonly string[] }) {
  if (tags.length === 0) return <span className="text-muted-foreground" aria-label="No tags">—</span>
  const hidden = tags.slice(VISIBLE_TAGS)
  return (
    <ul className="flex items-center gap-1" aria-label="Tags">
      {tags.slice(0, VISIBLE_TAGS).map((tag) => (
        <li key={tag} className="min-w-0">
          <Link
            to={searchPath({ tags: [tag] })}
            onClick={(event) => event.stopPropagation()}
            title={`Search documents tagged “${tag}”`}
            className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Badge variant="secondary" className="max-w-24 truncate hover:bg-secondary/70">
              {tag}
            </Badge>
          </Link>
        </li>
      ))}
      {hidden.length > 0 ? (
        <li>
          <Badge variant="outline" title={hidden.join(', ')}>
            +{hidden.length}
          </Badge>
        </li>
      ) : null}
    </ul>
  )
}

export function RecentDocumentsCard({ isPending, error, rows, limit, onRetry }: RecentDocumentsCardProps) {
  const openDocument = useOpenDocument()
  return (
    <Card className="shadow-sm" data-testid="recent-documents">
      <CardHeader>
        <CardTitle className="text-[15px] font-semibold">Recent Documents</CardTitle>
        <CardDescription className="text-xs">The first {limit} documents returned by the document service.</CardDescription>
        <CardAction>
          <Button asChild variant="link" size="sm">
            <Link to={ROUTES.search}>
              View All
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>

      {isPending ? (
        <TableSkeleton rows={limit} columns={4} />
      ) : error ? (
        <ErrorState
          title="Could not load recent documents"
          description={getErrorMessage(error)}
          onRetry={onRetry}
          className="py-8"
        />
      ) : !rows || rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents yet"
          description="Documents you upload will appear here."
          className="py-8"
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.upload}>
                <FileUp aria-hidden="true" />
                Upload your first document
              </Link>
            </Button>
          }
        />
      ) : (
        <Table aria-label="Recent documents" className="text-[13px]">
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="pl-4 sm:pl-6">Document Name</TableHead>
              <TableHead className="pr-4 sm:pr-2">Category</TableHead>
              <TableHead className="hidden sm:table-cell">Tags</TableHead>
              <TableHead className="hidden pr-6 text-right sm:table-cell">Document Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const title = row.fileName ?? row.remarks ?? 'Untitled document'
              const { Icon, className } = iconFor(row.fileName)
              return (
                <TableRow key={row.key} className="cursor-pointer" onClick={() => openDocument(row)}>
                  <TableCell className="pl-4 sm:pl-6">
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', className)}>
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <DocumentLink
                          row={row}
                          onClick={(event) => event.stopPropagation()}
                          className="block max-w-32 truncate font-medium outline-none hover:text-primary hover:underline focus-visible:underline min-[400px]:max-w-48 sm:max-w-64"
                          title={title}
                        >
                          {title}
                        </DocumentLink>
                        {/* Phones have no room for the date column: it goes under the name. */}
                        {row.documentDate ? (
                          <span className="block text-[11px] text-muted-foreground sm:hidden">
                            {formatDocumentDate(row.documentDate)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="pr-4 sm:pr-2">
                    <div className="flex flex-col items-start gap-0.5">
                      <CategoryBadge major={row.majorHead} />
                      {row.minorHead ? <span className="text-[11px] text-muted-foreground">{row.minorHead}</span> : null}
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <Tags tags={row.tags} />
                  </TableCell>
                  <TableCell className="hidden pr-6 text-right whitespace-nowrap text-muted-foreground sm:table-cell">
                    {row.documentDate ? formatDocumentDate(row.documentDate) : '—'}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </Card>
  )
}
