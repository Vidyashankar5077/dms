import { ArrowLeft, Download, ExternalLink, FileQuestion, FileText, FlaskConical, Loader2, Search, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EmptyState, PageHeader } from '@/components/common'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { env } from '@/config/env'
import { MAJOR_HEADS } from '@/constants/heads'
import { ROUTES } from '@/constants/routes'
import { useLoadedFile } from '@/hooks/useLoadedFile'
import { useObjectUrl } from '@/hooks/useObjectUrl'
import { documentFromState, readStashedDocument } from '@/lib/documentHandoff'
import { saveBlob } from '@/services/fileService'
import { UNAVAILABLE_MESSAGE, getFileSource, rowTitle } from '@/services/fileSource'
import { formatDocumentDate } from '@/utils/date'
import { formatFileSize } from '@/utils/file'
import { searchPath } from '@/utils/searchLinks'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-b py-2.5 text-[13px] last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
  )
}

const NONE = <span className="font-normal text-muted-foreground">—</span>

function PreviewMessage({ icon: Icon, title, text, error }: { icon: typeof FileQuestion; title: string; text: string; error?: boolean }) {
  return (
    <div role={error ? 'alert' : undefined} className="flex max-w-sm flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon className={error ? 'size-6 text-destructive' : 'size-6 text-muted-foreground'} aria-hidden="true" />
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-[13px] text-muted-foreground">{text}</p>
    </div>
  )
}

/**
 * One document's details: its fields, a preview and a download. There is no
 * "get one document" endpoint, so the row is the one the user clicked (carried
 * in router state, mirrored in session storage for refresh).
 */
export default function DocumentDetailsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const row = useMemo(() => documentFromState(location.state) ?? readStashedDocument(), [location.state])
  const [demoOn, setDemoOn] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const source = useMemo(() => (row ? getFileSource(row, { demoEnabled: demoOn }) : null), [row, demoOn])
  const file = useLoadedFile(source)
  const objectUrl = useObjectUrl(file.data?.blob)

  if (!row || !source) {
    return (
      <EmptyState
        className="py-20"
        icon={FileQuestion}
        title="No document selected"
        description="Open a document from the dashboard or from the search results to see its details."
        action={
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={ROUTES.dashboard}>Dashboard</Link>
            </Button>
            <Button asChild size="sm">
              <Link to={ROUTES.search}>Search documents</Link>
            </Button>
          </div>
        }
      />
    )
  }

  const title = rowTitle(row)
  const category = [row.majorHead, row.minorHead].filter(Boolean).join(' › ')
  const date = row.documentDate ? formatDocumentDate(row.documentDate) : undefined
  const major = MAJOR_HEADS.find((head) => head === row.majorHead)
  const canOpen = source.kind !== 'unavailable'
  // `location.key` is "default" when this page was the first one loaded in the tab.
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(ROUTES.search))

  async function download() {
    setDownloading(true)
    try {
      const loaded = file.data ?? (await file.refetch()).data
      if (!loaded) throw new Error('The file could not be loaded.')
      saveBlob(loaded.blob, loaded.fileName)
      toast.success(`Downloaded ${loaded.fileName}`)
    } catch (cause) {
      toast.error('Download failed', {
        description: cause instanceof Error ? cause.message : 'The file could not be downloaded.',
      })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <PageHeader
        icon={FileText}
        title={title}
        description={[category, date].filter(Boolean).join(' · ') || 'Document details'}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={goBack}>
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
            <Button size="sm" onClick={() => void download()} disabled={!canOpen || downloading}>
              {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
              Download
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" data-testid="document-preview">
          <CardHeader>
            <CardTitle>Preview</CardTitle>
            <CardDescription>PDF and image files are shown here.</CardDescription>
          </CardHeader>
          <CardContent className="gap-3">
            {source.kind === 'demo' ? (
              <p className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
                <FlaskConical className="size-3.5 shrink-0" aria-hidden="true" />
                Demo file: generated in your browser as a stand-in. It is not the document stored on the server.
              </p>
            ) : null}
            <div className="flex min-h-72 items-center justify-center overflow-auto rounded-lg border bg-muted/30">
              {source.kind === 'unavailable' ? (
                <PreviewMessage icon={FileQuestion} title="No file to preview" text={UNAVAILABLE_MESSAGE[source.reason]} />
              ) : file.isPending ? (
                <div role="status" className="flex flex-col items-center gap-2 text-[13px] text-muted-foreground">
                  <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                  Loading document…
                </div>
              ) : file.isError ? (
                <div className="flex flex-col items-center">
                  <PreviewMessage icon={TriangleAlert} error title="Could not load the document" text={file.error.message} />
                  <div className="flex gap-2 pb-8">
                    <Button variant="outline" size="sm" onClick={() => void file.refetch()}>
                      Try again
                    </Button>
                    {source.kind === 'remote' ? (
                      <Button variant="outline" size="sm" asChild>
                        <a href={source.url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink aria-hidden="true" />
                          Open in new tab
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : file.data && objectUrl ? (
                file.data.kind === 'pdf' ? (
                  <iframe title={`PDF preview: ${title}`} src={objectUrl} className="h-[60vh] w-full bg-background" />
                ) : file.data.kind === 'image' ? (
                  <img src={objectUrl} alt={`Preview of ${title}`} className="max-h-[60vh] max-w-full object-contain" />
                ) : (
                  <PreviewMessage
                    icon={FileQuestion}
                    title="Preview is not available for this file type"
                    text={`${file.data.fileName} (${file.data.mime}, ${formatFileSize(file.data.blob.size)}) can’t be shown here. You can still download it.`}
                  />
                )
              ) : null}
            </div>
            {!canOpen && env.demoFilesEnabled ? (
              <Button variant="outline" size="sm" className="w-fit" onClick={() => setDemoOn(true)}>
                <FlaskConical aria-hidden="true" />
                Show a demo file
              </Button>
            ) : null}
            {demoOn ? (
              <Button variant="ghost" size="sm" className="w-fit" onClick={() => setDemoOn(false)}>
                Hide demo file
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card className="h-fit" data-testid="document-info">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl>
              <Detail label="Name">{row.fileName ?? NONE}</Detail>
              <Detail label="Category">
                {major ? (
                  <Link className="text-primary hover:underline" to={searchPath({ majorHead: major })}>
                    {major}
                  </Link>
                ) : (
                  (row.majorHead ?? NONE)
                )}
              </Detail>
              <Detail label="Name / Dept.">{row.minorHead ?? NONE}</Detail>
              <Detail label="Document date">{date ?? NONE}</Detail>
              <Detail label="Remarks">{row.remarks ?? NONE}</Detail>
              <Detail label="Tags">
                {row.tags.length > 0 ? (
                  <ul className="flex flex-wrap gap-1" aria-label="Tags">
                    {row.tags.map((tag) => (
                      <li key={tag}>
                        <Link to={searchPath({ tags: [tag] })} title={`Search documents tagged “${tag}”`}>
                          <Badge variant="secondary" className="hover:bg-secondary/70">
                            {tag}
                          </Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  NONE
                )}
              </Detail>
              {row.uploadedBy ? <Detail label="Uploaded by">{row.uploadedBy}</Detail> : null}
              {row.id ? <Detail label="Document ID">{row.id}</Detail> : null}
            </dl>
            <Button asChild variant="outline" size="sm" className="mt-1 w-full">
              <Link to={major ? searchPath({ majorHead: major }) : ROUTES.search}>
                <Search aria-hidden="true" />
                {major ? `More ${major} documents` : 'Search documents'}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
