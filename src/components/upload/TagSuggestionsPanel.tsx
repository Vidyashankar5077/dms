import { Check, Loader2, ScanText, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useDocumentAnalysis } from '@/hooks/useDocumentAnalysis'
import { isUsefulText, suggestTags } from '@/lib/tagSuggestions'

interface TagSuggestionsPanelProps {
  file: File
  /** Tags currently on the form. */
  tags: readonly string[]
  maxTags: number
  maxTagLength: number
  /** Called only with tags the user accepted. Nothing is saved until the form itself is submitted. */
  onAccept: (accepted: string[]) => void
}

const METHOD_NOTE = {
  'image-ocr': 'Text was recognised from the image.',
  'pdf-text': 'Text was read from the PDF.',
  'pdf-ocr': 'This PDF is a scan, so its pages were recognised as images.',
} as const

export function TagSuggestionsPanel({ file, tags, maxTags, maxTagLength, onAccept }: TagSuggestionsPanelProps) {
  const { state, start, cancel } = useDocumentAnalysis(file)
  const [rejected, setRejected] = useState<ReadonlySet<string>>(new Set())
  const [showText, setShowText] = useState(false)

  const result = state.status === 'done' ? state.result : null
  const suggestions = useMemo(() => {
    if (!result) return []
    return suggestTags(result.text, result.words, { existing: [...tags, ...rejected], maxTagLength })
  }, [result, tags, rejected, maxTagLength])

  const full = tags.length >= maxTags
  const room = Math.max(0, maxTags - tags.length)

  function accept(tag: string) {
    if (!full) onAccept([tag])
  }
  function reject(tag: string) {
    setRejected((prev) => new Set(prev).add(tag.toLowerCase()))
  }

  return (
    <section aria-labelledby="ai-tags-heading" className="space-y-3 border-t pt-4">
      <div className="space-y-1">
        <h3 id="ai-tags-heading" className="flex items-center gap-2 text-sm font-medium">
          <ScanText className="size-4 text-primary" aria-hidden="true" />
          Suggested tags
        </h3>
        <p className="text-xs text-muted-foreground">
          Reads the text in this file and proposes tags. You choose which to add; nothing is saved until you upload.
        </p>
      </div>

      {state.status === 'idle' ? (
        <div className="space-y-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void start()}>
            <ScanText aria-hidden="true" />
            Suggest tags
          </Button>
          <p className="text-xs text-muted-foreground">
            Runs in your browser, so the file never leaves your device. The first run downloads about 5 MB of recognition data.
          </p>
        </div>
      ) : null}

      {state.status === 'running' ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {state.progress.label}
          </p>
          <Progress value={Math.round(state.progress.fraction * 100)} aria-label="Analysis progress" />
          <Button type="button" variant="ghost" size="sm" onClick={cancel}>
            Cancel
          </Button>
        </div>
      ) : null}

      {state.status === 'error' ? (
        <Alert variant="destructive">
          <AlertTitle>Could not suggest tags</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{state.message}</p>
            {state.kind === 'engine' || state.kind === 'unreadable' ? (
              <Button type="button" variant="outline" size="sm" onClick={() => void start()}>
                Try again
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {result ? (
        <div className="space-y-3">
          {!isUsefulText(result.text) ? (
            <Alert>
              <AlertTitle>No readable text found</AlertTitle>
              <AlertDescription>
                This file has little or no text to read, so no tags were suggested. You can still add tags by hand.
              </AlertDescription>
            </Alert>
          ) : suggestions.length === 0 ? (
            <Alert>
              <AlertTitle>No more suggestions</AlertTitle>
              <AlertDescription>Every tag found in this file is already added or was dismissed.</AlertDescription>
            </Alert>
          ) : (
            <>
              <ul className="flex flex-wrap gap-2" aria-label="Suggested tags">
                {suggestions.map((s) => (
                  <li key={s.tag}>
                    <Badge variant="secondary" className="h-7 gap-1 pr-1 pl-2.5 text-sm" title={`Suggested from: ${s.reason}`}>
                      {s.tag}
                      <button
                        type="button"
                        onClick={() => accept(s.tag)}
                        disabled={full}
                        aria-label={`Add tag ${s.tag}`}
                        className="rounded-sm p-1 text-primary hover:bg-primary/10 disabled:opacity-40"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => reject(s.tag)}
                        aria-label={`Dismiss tag ${s.tag}`}
                        className="rounded-sm p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </Badge>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={full}
                  onClick={() => onAccept(suggestions.slice(0, room).map((s) => s.tag))}
                >
                  Add all{suggestions.length > room ? ` (first ${room})` : ''}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setRejected((prev) => new Set([...prev, ...suggestions.map((s) => s.tag.toLowerCase())]))}
                >
                  Dismiss all
                </Button>
              </div>
              {full ? <p className="text-xs text-muted-foreground">The tag limit ({maxTags}) is reached. Remove a tag to add another.</p> : null}
            </>
          )}

          <p className="text-xs text-muted-foreground">
            {METHOD_NOTE[result.method]}
            {result.pagesRead < result.pagesTotal ? ` Only the first ${result.pagesRead} of ${result.pagesTotal} pages were read.` : ''}
          </p>
          {result.text.trim() ? (
            <div>
              <Button type="button" variant="link" size="xs" className="px-0" aria-expanded={showText} onClick={() => setShowText((v) => !v)}>
                {showText ? 'Hide recognised text' : 'Show recognised text'}
              </Button>
              {showText ? (
                <pre className="mt-1 max-h-48 overflow-auto rounded-md border bg-muted/40 p-2 text-xs whitespace-pre-wrap">
                  {result.text.trim().slice(0, 4000)}
                </pre>
              ) : null}
            </div>
          ) : null}
          <Button type="button" variant="ghost" size="xs" onClick={() => void start()}>
            Analyse again
          </Button>
        </div>
      ) : null}
    </section>
  )
}
