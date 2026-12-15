import { Loader2, Sparkles } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconTitle } from '@/components/common'
import { CARD_HEADER_DIVIDED, PRIMARY_GRADIENT } from '@/lib/styles'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { env } from '@/config/env'
import { NL_MAX_LENGTH, type Interpretation } from '@/lib/naturalQuery'
import { interpretQuery } from '@/services/naturalSearchService'
import type { SearchFormValues } from '@/schemas/search'

const NL_EXAMPLES = [
  'Find HR files uploaded last week',
  'Finance documents from last month tagged invoice',
  'Personal files from John in 2025',
] as const

interface NaturalLanguageSearchProps {
  /** Receives the structured filters; the page applies them to the URL, which runs the real search. */
  onApply: (filters: SearchFormValues) => void
}

type Status = { kind: 'idle' } | { kind: 'working' } | { kind: 'done'; result: Interpretation } | { kind: 'error' }

export function NaturalLanguageSearch({ onApply }: NaturalLanguageSearchProps) {
  const inputId = useId()
  const [text, setText] = useState('')
  const [useAi, setUseAi] = useState(false)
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

  return (
    <Card>
      <CardHeader className={CARD_HEADER_DIVIDED}>
        <CardTitle>
          <IconTitle icon={Sparkles}>Ask in plain words</IconTitle>
        </CardTitle>
        <CardDescription>
          Describe what you are looking for. It is turned into the filters below and searched for you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row" role="search" aria-label="Natural language search">
          <label htmlFor={inputId} className="sr-only">
            Describe the documents you want to find
          </label>
          <Input
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={NL_MAX_LENGTH}
            placeholder="e.g. Find HR files uploaded last week"
            autoComplete="off"
            className="flex-1"
          />
          <Button type="submit" className={PRIMARY_GRADIENT} disabled={working || text.trim() === ''}>
            {working ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
            {working ? 'Understanding…' : 'Find'}
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Try:</span>
          {NL_EXAMPLES.map((example) => (
            <Button
              key={example}
              type="button"
              variant="outline"
              size="xs"
              disabled={working}
              onClick={() => runExample(example)}
              className="h-auto max-w-full py-1 text-left whitespace-normal"
            >
              {example}
            </Button>
          ))}
        </div>

        {env.nlSearchLlmEnabled ? (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              role="switch"
              checked={useAi}
              onChange={(e) => setUseAi(e.target.checked)}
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
        ) : null}

        <div aria-live="polite" className="space-y-2">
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
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">
                  Understood as{status.result.source === 'ai' ? ' (AI)' : ''}:
                </span>
                {status.result.understood.map((item) => (
                  <Badge key={`${item.kind}-${item.label}`} variant="secondary">
                    {item.label}
                  </Badge>
                ))}
              </div>
              {status.result.notes.map((note) => (
                <p key={note} className="text-xs text-muted-foreground">
                  {note}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
