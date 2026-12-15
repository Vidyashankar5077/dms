import { Info, Loader2, MessageSquareText, Sparkles, TriangleAlert } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { env } from '@/config/env'
import { useAiAvailability } from '@/hooks/useAiAvailability'
import { PRIMARY_GRADIENT } from '@/lib/styles'
import { NL_MAX_LENGTH, type Interpretation } from '@/lib/naturalQuery'
import { cn } from '@/lib/utils'
import { interpretQuery } from '@/services/naturalSearchService'
import type { SearchFormValues } from '@/schemas/search'

const NL_EXAMPLES = [
  'Find HR files uploaded last week',
  'Finance documents from last month',
  'Personal files from John in 2025',
] as const

interface NaturalLanguageSearchProps {
  /** Receives the structured filters; the page applies them to the URL, which runs the real search. */
  onApply: (filters: SearchFormValues) => void
}

type Status = { kind: 'idle' } | { kind: 'working' } | { kind: 'done'; result: Interpretation } | { kind: 'error' }

/**
 * Natural-language search. The sentence is turned into the app's structured filters (by the
 * built-in parser, or optionally an AI model behind this site's own server function: the LLM key
 * is never in the browser), those filters are applied, and the normal search API runs.
 */
export function NaturalLanguageSearch({ onApply }: NaturalLanguageSearchProps) {
  const inputId = useId()
  const [text, setText] = useState('')
  const ai = useAiAvailability()
  // AI is on by default once the server confirms it can work; the user can switch it off.
  const [aiChoice, setAiChoice] = useState<boolean | null>(null)
  const useAi = ai.state === 'ready' && (aiChoice ?? true)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  // Only the newest request may update the screen.
  const runId = useRef(0)

  async function run(sentence: string) {
    const trimmed = sentence.trim()
    if (!trimmed) return
    const id = ++runId.current
    setStatus({ kind: 'working' })
    try {
      const result = await interpretQuery(trimmed, { useAi })
      if (id !== runId.current) return
      setStatus({ kind: 'done', result })
      // Nothing understood: keep the current results rather than running an unfiltered search.
      if (result.understood.length > 0) onApply(result.filters)
    } catch {
      if (id !== runId.current) return
      setStatus({ kind: 'error' })
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void run(text)
  }

  function runExample(example: string) {
    setText(example)
    void run(example)
  }

  const working = status.kind === 'working'
  const aiFellBack = status.kind === 'done' ? status.result.aiUnavailableReason : undefined

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      className="relative overflow-hidden rounded-2xl bg-linear-to-br from-[oklch(0.96_0.035_285)] via-[oklch(0.965_0.03_275)] to-[oklch(0.985_0.012_270)] p-4 ring-1 ring-indigo-200/70 sm:p-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 size-52 rounded-full bg-violet-400/15 blur-3xl"
      />
      <Sparkle className="pointer-events-none absolute top-4 right-6 hidden size-8 text-indigo-300 sm:block" />
      <Sparkle className="pointer-events-none absolute top-12 right-14 hidden size-4 text-violet-300 sm:block" />

      <div className="relative flex items-start gap-3.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-[#6a4fe0] to-[#3f51e0] text-white shadow-md shadow-indigo-500/30">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${inputId}-title`} className="text-base font-semibold tracking-tight text-foreground">
              AI Search
            </h2>
            {ai.state === 'ready' ? (
              <Badge className="bg-indigo-100 text-indigo-700" data-testid="ai-status">
                AI model available
              </Badge>
            ) : ai.state === 'checking' ? (
              <Badge className="bg-slate-100 text-slate-600" data-testid="ai-status">
                Checking AI…
              </Badge>
            ) : (
              <Badge className="bg-amber-100 text-amber-800" data-testid="ai-status">
                AI model unavailable
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Search in natural language. Describe what you&apos;re looking for and it is turned into the filters below.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Natural language search"
        className="relative mt-4 flex flex-col gap-2 rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-indigo-200/80 focus-within:ring-2 focus-within:ring-indigo-400 sm:flex-row sm:items-center"
      >
        <label htmlFor={inputId} className="sr-only">
          Describe the documents you want to find
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-2 px-2.5">
          <MessageSquareText className="size-4 shrink-0 text-indigo-400" aria-hidden="true" />
          <input
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={NL_MAX_LENGTH}
            placeholder="e.g. Find HR files uploaded last week, or Finance documents from last month"
            autoComplete="off"
            className="h-9 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground/80"
          />
        </div>
        <Button
          type="submit"
          className={cn(PRIMARY_GRADIENT, 'h-9 rounded-lg px-5 sm:min-w-28')}
          disabled={working || text.trim() === ''}
        >
          {working ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {working ? 'Thinking…' : 'Ask AI'}
        </Button>
      </form>

      <div className="relative mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-foreground/80">Try these:</span>
        {NL_EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={working}
            onClick={() => runExample(example)}
            className="max-w-full rounded-full bg-white/80 px-3 py-1 text-left text-xs font-medium text-foreground/90 ring-1 ring-indigo-200 transition hover:bg-white hover:ring-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none disabled:opacity-60"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="relative mt-3 space-y-2.5" aria-live="polite">
        {ai.state === 'ready' ? (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              role="switch"
              checked={useAi}
              onChange={(e) => setAiChoice(e.target.checked)}
              className="mt-1 size-4 accent-primary"
            />
            <span>
              Use AI to interpret
              <span className="block text-xs text-muted-foreground">
                Your sentence is sent to this site&apos;s server function and on to Groq. Documents and tags are never sent. If it
                is unavailable the built-in parser is used.
              </span>
            </span>
          </label>
        ) : ai.state === 'unavailable' ? (
          <p className="flex items-start gap-2 text-xs text-muted-foreground" data-testid="ai-unavailable-note">
            <Info className="mt-0.5 size-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              {!env.nlSearchLlmEnabled
                ? 'The AI model is not enabled on this deployment'
                : ai.reason === 'not-configured'
                  ? 'The AI model is not configured on the server (no API key is set)'
                  : 'The AI service could not be reached'}
              , so your sentence is read by the built-in parser in your browser (category, department, dates and
              tags). Nothing is sent anywhere.
            </span>
          </p>
        ) : null}

        {working ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Working out the filters…
          </p>
        ) : null}

        {status.kind === 'error' ? (
          <Alert variant="destructive">
            <AlertTitle>That sentence could not be processed</AlertTitle>
            <AlertDescription>Please try again, or use the filters below.</AlertDescription>
          </Alert>
        ) : null}

        {aiFellBack ? (
          <Alert className="border-amber-300 bg-amber-50 text-amber-900" data-testid="ai-fallback">
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>AI search is unavailable right now</AlertTitle>
            <AlertDescription className="text-amber-900/90">
              {capitalise(aiFellBack)}. The built-in parser was used instead.
            </AlertDescription>
          </Alert>
        ) : null}

        {status.kind === 'done' && status.result.understood.length === 0 ? (
          <Alert>
            <AlertTitle>No filters found in that sentence</AlertTitle>
            <AlertDescription>
              Try a category, a department such as HR or Finance, a date such as &quot;last week&quot;, or a tag like
              &quot;tagged invoice&quot;. Your results were not changed.
            </AlertDescription>
          </Alert>
        ) : null}

        {status.kind === 'done' && status.result.understood.length > 0 ? (
          <div className="space-y-2 rounded-lg bg-white/70 p-3 ring-1 ring-indigo-100">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Understood as{status.result.source === 'ai' ? ' (AI)' : ''}:</span>
              {status.result.understood.map((item) => (
                <Badge key={`${item.kind}-${item.label}`} className="bg-indigo-100 text-indigo-800">
                  {item.label}
                </Badge>
              ))}
            </div>
            {status.result.notes
              // The unavailable reason already has its own alert above.
              .filter((note) => !(aiFellBack && note.startsWith('AI mode was skipped')))
              .map((note) => (
                <p key={note} className="text-xs text-muted-foreground">
                  {note}
                </p>
              ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path d="M12 1.5c.7 5.6 4.9 9.8 10.5 10.5-5.6.7-9.8 4.9-10.5 10.5C11.3 16.9 7.1 12.7 1.5 12 7.1 11.3 11.3 7.1 12 1.5Z" fill="currentColor" />
    </svg>
  )
}
