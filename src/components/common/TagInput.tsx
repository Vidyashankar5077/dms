import { X } from 'lucide-react'
import { useId, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface TagInputProps {
  value: string[]
  onChange: (tags: string[]) => void
  id?: string
  placeholder?: string
  maxTags?: number
  disabled?: boolean
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * Chip/token input. Enter or comma commits a tag; Backspace on an empty field
 * removes the last one. Tag suggestions from the API (`documentTags`) are
 * added in Phase 3 via a debounced query.
 */
export function TagInput({
  value,
  onChange,
  id,
  placeholder = 'Type a tag and press Enter',
  maxTags = 20,
  disabled,
  ...aria
}: TagInputProps) {
  const [draft, setDraft] = useState('')
  const generatedId = useId()
  const inputId = id ?? generatedId

  function addTags(raw: string) {
    const incoming = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    if (incoming.length === 0) return
    const existing = new Set(value.map((t) => t.toLowerCase()))
    const next = [...value]
    for (const tag of incoming) {
      if (next.length >= maxTags) break
      if (!existing.has(tag.toLowerCase())) {
        existing.add(tag.toLowerCase())
        next.push(tag)
      }
    }
    onChange(next)
    setDraft('')
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTags(draft)
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text')
    if (text.includes(',')) {
      e.preventDefault()
      addTags(text)
    }
  }

  return (
    <div
      className={cn(
        'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
        aria['aria-invalid'] && 'border-destructive focus-within:ring-destructive/20',
        disabled && 'pointer-events-none opacity-50',
      )}
    >
      {value.map((tag) => (
        <Badge key={tag} variant="secondary" className="gap-1 pr-1">
          {tag}
          <button
            type="button"
            onClick={() => onChange(value.filter((t) => t !== tag))}
            className="rounded-sm p-0.5 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Remove tag ${tag}`}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </Badge>
      ))}
      <input
        id={inputId}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={() => addTags(draft)}
        placeholder={value.length === 0 ? placeholder : ''}
        className="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        {...aria}
      />
    </div>
  )
}
