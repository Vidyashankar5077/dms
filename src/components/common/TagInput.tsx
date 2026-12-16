import { ChevronDown, Plus, Tag, X } from 'lucide-react'
import {
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export interface TagInputProps {
  value: string[]
  onChange: (tags: string[]) => void
  id?: string
  placeholder?: string
  maxTags?: number
  maxTagLength?: number
  /** Wording of the option that adds the typed text as a new tag ("Create new tag" on upload, "Add tag" when filtering). */
  createLabel?: string
  disabled?: boolean
  /** Existing tags matching the current text (e.g. from the API). */
  suggestions?: readonly string[]
  isLoadingSuggestions?: boolean
  /** True when suggestions could not be loaded; typing new tags still works. */
  suggestionsUnavailable?: boolean
  /** Called with the raw text as the user types (debounce in the caller). */
  onQueryChange?: (query: string) => void
  /** Extra classes for the bordered field (e.g. a taller control). */
  className?: string
  /** Show a chevron at the right edge that reflects the open suggestion list. */
  chevron?: boolean
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

type Option = { kind: 'existing' | 'create'; label: string }

const norm = (s: string) => s.trim().toLowerCase()

/**
 * Chip input with optional autocomplete (ARIA combobox pattern).
 *
 * - Type to search existing tags; ArrowUp/Down + Enter (or click) selects one.
 * - Enter or comma with no highlighted option creates a new tag from the text.
 * - Backspace on an empty field removes the last tag; Escape closes the list.
 * - Tags are de-duplicated case-insensitively and capped by count and length.
 */
export function TagInput({
  value,
  onChange,
  id,
  placeholder = 'Type a tag and press Enter',
  maxTags = 20,
  maxTagLength = 50,
  createLabel = 'Create new tag',
  disabled,
  suggestions = [],
  isLoadingSuggestions = false,
  suggestionsUnavailable = false,
  onQueryChange,
  className,
  chevron = false,
  ...aria
}: TagInputProps) {
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [notice, setNotice] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const generatedId = useId()
  const inputId = id ?? `${generatedId}-input`
  const listId = `${generatedId}-list`
  const noticeId = `${generatedId}-notice`

  const selected = new Set(value.map(norm))
  const trimmed = draft.trim()
  const existing = suggestions.filter((s) => !selected.has(norm(s)))
  const canCreate =
    trimmed !== '' &&
    !selected.has(norm(trimmed)) &&
    !suggestions.some((s) => norm(s) === norm(trimmed)) &&
    value.length < maxTags
  const options: Option[] = [
    ...existing.map((label) => ({ kind: 'existing' as const, label })),
    ...(canCreate ? [{ kind: 'create' as const, label: trimmed }] : []),
  ]
  const showPopup = open && trimmed !== '' && (options.length > 0 || isLoadingSuggestions || suggestionsUnavailable)
  const activeOption = active >= 0 && active < options.length ? options[active] : undefined

  function changeDraft(next: string) {
    setDraft(next)
    setActive(-1)
    setOpen(true)
    setNotice(null)
    onQueryChange?.(next)
  }

  function clearDraft() {
    setDraft('')
    setActive(-1)
    onQueryChange?.('')
  }

  /** Adds one or more tags (comma-separated); returns after clearing the draft. */
  function addTags(raw: string) {
    const incoming = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    if (incoming.length === 0) {
      clearDraft()
      return
    }

    const known = new Set(value.map(norm))
    const next = [...value]
    let message: string | null = null
    for (const tag of incoming) {
      if (tag.length > maxTagLength) {
        message = `Tags can be at most ${maxTagLength} characters.`
        continue
      }
      if (known.has(norm(tag))) continue
      if (next.length >= maxTags) {
        message = `You can add up to ${maxTags} tags.`
        break
      }
      known.add(norm(tag))
      next.push(tag)
    }
    setNotice(message)
    if (next.length !== value.length) onChange(next)
    if (message === null || next.length !== value.length) clearDraft()
    setOpen(false)
  }

  function choose(option: Option) {
    addTags(option.label)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case 'ArrowDown':
        if (options.length === 0) return
        e.preventDefault()
        setOpen(true)
        setActive((i) => (i + 1) % options.length)
        break
      case 'ArrowUp':
        if (options.length === 0) return
        e.preventDefault()
        setOpen(true)
        setActive((i) => (i <= 0 ? options.length - 1 : i - 1))
        break
      case 'Enter':
        e.preventDefault() // never submit the surrounding form from here
        if (showPopup && activeOption) choose(activeOption)
        else addTags(draft)
        break
      case ',':
        e.preventDefault()
        addTags(draft)
        break
      case 'Escape':
        if (open) {
          e.preventDefault()
          setOpen(false)
          setActive(-1)
        }
        break
      case 'Backspace':
        if (draft === '' && value.length > 0) onChange(value.slice(0, -1))
        break
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text')
    if (text.includes(',')) {
      e.preventDefault()
      addTags(text)
    }
  }

  function onBlur(e: FocusEvent<HTMLDivElement>) {
    // Only when focus leaves the whole widget (clicking an option keeps it inside).
    if (containerRef.current?.contains(e.relatedTarget)) return
    if (draft.trim() !== '') addTags(draft)
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative" onBlur={onBlur}>
      <div
        className={cn(
          'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
          aria['aria-invalid'] && 'border-destructive focus-within:ring-destructive/20',
          disabled && 'pointer-events-none opacity-50',
          className,
        )}
        onClick={() => document.getElementById(inputId)?.focus()}
      >
        {value.map((tag) => (
          <Badge key={tag} variant="secondary" className="h-6 max-w-full gap-1 bg-primary/10 pr-1 pl-2.5 text-[13px] text-primary">
            {/* A long tag is shortened rather than stretching the whole form past the screen. */}
            <span className="truncate" title={tag}>
              {tag}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation()
                onChange(value.filter((t) => t !== tag))
              }}
              className="shrink-0 rounded-full p-0.5 hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={`Remove tag ${tag}`}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </Badge>
        ))}
        <input
          id={inputId}
          role="combobox"
          aria-expanded={showPopup}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showPopup && activeOption ? `${listId}-${active}` : undefined}
          aria-invalid={aria['aria-invalid']}
          aria-describedby={[aria['aria-describedby'], notice ? noticeId : undefined].filter(Boolean).join(' ') || undefined}
          autoComplete="off"
          value={draft}
          disabled={disabled}
          onChange={(e) => changeDraft(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={placeholder}
          className="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        />
        {chevron ? (
          <ChevronDown
            aria-hidden="true"
            className={cn('ml-auto size-4 shrink-0 text-muted-foreground transition-transform', showPopup && 'rotate-180')}
          />
        ) : null}
      </div>

      {showPopup ? (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md">
          <ul id={listId} role="listbox" aria-label="Tag suggestions" className="max-h-56 overflow-auto py-1">
            {options.map((option, index) => (
              <li
                key={`${option.kind}-${option.label}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // Keep focus in the input so blur does not commit the half-typed text.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  'flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm',
                  index === active && 'bg-accent text-accent-foreground',
                )}
              >
                {option.kind === 'create' ? (
                  <>
                    <Plus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">
                      {createLabel} <span className="font-medium">“{option.label}”</span>
                    </span>
                  </>
                ) : (
                  <>
                    <Tag className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{option.label}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
          {isLoadingSuggestions ? (
            <p role="status" className="border-t px-3 py-1.5 text-xs text-muted-foreground">
              Searching existing tags…
            </p>
          ) : suggestionsUnavailable ? (
            <p role="status" className="border-t px-3 py-1.5 text-xs text-muted-foreground">
              Suggestions are unavailable right now. You can still add your own tags.
            </p>
          ) : null}
        </div>
      ) : null}

      {notice ? (
        <p id={noticeId} role="alert" className="mt-1 text-sm text-destructive">
          {notice}
        </p>
      ) : null}
    </div>
  )
}
