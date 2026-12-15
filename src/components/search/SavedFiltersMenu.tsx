import { Bookmark, ChevronDown, Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useSavedFilters } from '@/hooks/useSavedFilters'
import {
  SAVED_FILTERS_LIMIT,
  SAVED_FILTER_NAME_MAX,
  describeSavedFilter,
  savedFilterToValues,
  type SaveFilterError,
} from '@/lib/savedFilters'
import { searchFormSchema, type SearchFormValues } from '@/schemas/search'

const SAVE_ERROR: Record<SaveFilterError, string> = {
  'name-required': 'Give the filter a name.',
  'nothing-to-save': 'Set at least one filter before saving.',
  'limit-reached': `You can keep up to ${SAVED_FILTERS_LIMIT} saved filters. Delete one first.`,
  'storage-unavailable': 'Saving is not available in this browser (storage is blocked or full).',
}

interface SavedFiltersMenuProps {
  /** Who the list belongs to (the signed-in user's mobile number). */
  owner: string | undefined
  /** The filters as they are in the form right now (applied or not). */
  getCurrent: () => SearchFormValues
  /** Puts saved filters into the form and runs the search. */
  onApply: (filters: SearchFormValues) => void
}

/** "Save Filter" and "Saved Filters": named filter sets kept in this browser (no server involved). */
export function SavedFiltersMenu({ owner, getCurrent, onApply }: SavedFiltersMenuProps) {
  const { list, save, remove } = useSavedFilters(owner)
  const nameId = useId()
  const [saveOpen, setSaveOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = searchFormSchema.safeParse(getCurrent())
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'The filters are not valid.')
      return
    }
    const result = save(name, parsed.data)
    if (!result.ok) {
      setError(SAVE_ERROR[result.error])
      return
    }
    toast.success('Filter saved', { description: `“${name.trim()}” is in Saved Filters.` })
    setSaveOpen(false)
    setName('')
    setError(null)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover
        open={saveOpen}
        onOpenChange={(open) => {
          setSaveOpen(open)
          if (!open) setError(null)
        }}
      >
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="bg-white">
            <Bookmark aria-hidden="true" />
            Save Filter
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72">
          <form onSubmit={submit} className="space-y-3" aria-label="Save current filters">
            <div className="space-y-1.5">
              <label htmlFor={nameId} className="text-sm font-medium">
                Name this filter
              </label>
              <Input
                id={nameId}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={SAVED_FILTER_NAME_MAX}
                placeholder="e.g. HR invoices"
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${nameId}-error` : undefined}
              />
              {error ? (
                <p id={`${nameId}-error`} role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Saved in this browser only.</p>
              )}
            </div>
            <Button type="submit" size="sm" className="w-full" disabled={name.trim() === ''}>
              Save
            </Button>
          </form>
        </PopoverContent>
      </Popover>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="bg-white">
            Saved Filters
            {list.length > 0 ? (
              <span className="rounded-full bg-primary/10 px-1.5 text-xs text-primary" aria-label={`${list.length} saved`}>
                {list.length}
              </span>
            ) : null}
            <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
          <DropdownMenuLabel>Saved filters</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {list.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              Nothing saved yet. Set some filters, then choose Save Filter.
            </p>
          ) : (
            list.map((saved) => (
              <div key={saved.id} className="flex items-center gap-1">
                <DropdownMenuItem className="min-w-0 flex-1 flex-col items-start gap-0" onSelect={() => onApply(savedFilterToValues(saved))}>
                  <span className="w-full truncate font-medium">{saved.name}</span>
                  <span className="w-full truncate text-xs text-muted-foreground">{describeSavedFilter(saved)}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  aria-label={`Delete saved filter ${saved.name}`}
                  className="size-8 shrink-0 justify-center p-0 text-muted-foreground hover:text-destructive"
                  onSelect={(event) => {
                    event.preventDefault() // keep the menu open so several can be removed
                    remove(saved.id)
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </DropdownMenuItem>
              </div>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
