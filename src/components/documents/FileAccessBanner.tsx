import { FlaskConical, Info } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

interface FileAccessBannerProps {
  /** Rows on this page without a real file location. */
  withoutFile: number
  total: number
  demoAvailable: boolean
  demoOn: boolean
  onToggleDemo: () => void
}

/**
 * Explains why some or all rows cannot be previewed or downloaded, and offers
 * the labelled demo mode. Rendered only when at least one row lacks a file.
 */
export function FileAccessBanner({ withoutFile, total, demoAvailable, demoOn, onToggleDemo }: FileAccessBannerProps) {
  if (withoutFile === 0) return null

  if (demoOn) {
    return (
      <Alert className="mx-6 mb-4 w-auto border-warning/50 bg-warning/10">
        <FlaskConical aria-hidden="true" />
        <AlertTitle>Demo files are on</AlertTitle>
        <AlertDescription>
          <p>
            The API has no download endpoint and these results carry no file location, so preview, download and ZIP use
            files generated in your browser. They are not your stored documents.
          </p>
          <Button variant="outline" size="sm" className="mt-2" onClick={onToggleDemo}>
            Turn off demo files
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Alert className="mx-6 mb-4 w-auto">
      <Info aria-hidden="true" />
      <AlertTitle>
        {withoutFile === total ? 'Preview and download are unavailable' : `${withoutFile} of ${total} documents have no file`}
      </AlertTitle>
      <AlertDescription>
        <p>
          The search response does not include a file location for{' '}
          {withoutFile === total ? 'these documents' : 'some documents'}, and the API has no download endpoint, so they
          cannot be previewed or downloaded.
        </p>
        {import.meta.env.DEV ? (
          <p className="mt-1 text-xs">
            Developer: the file URL is read from the field named by <code>VITE_SEARCH_FILE_URL_KEY</code> (default <code>file_url</code>).
          </p>
        ) : null}
        {demoAvailable ? (
          <Button variant="outline" size="sm" className="mt-2" onClick={onToggleDemo}>
            <FlaskConical aria-hidden="true" />
            Use demo files
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
