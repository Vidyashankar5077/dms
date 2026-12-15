import { zodResolver } from '@hookform/resolvers/zod'
import { endOfDay, startOfDay, startOfYear, subDays } from 'date-fns'
import { ChevronDown, Plus, RefreshCw, Search, SlidersHorizontal, User } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { DatePickerField, FormField, TagAutocompleteInput } from '@/components/common'
import { SavedFiltersMenu } from '@/components/search/SavedFiltersMenu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { SEARCH_LIMITS } from '@/constants/search'
import { useAuth } from '@/hooks/useAuth'
import { PRIMARY_GRADIENT } from '@/lib/styles'
import { cn } from '@/lib/utils'
import { searchFormSchema, type SearchFormValues } from '@/schemas/search'
import { EMPTY_FILTERS, filtersKey } from '@/utils/searchParams'

/** Radix Select cannot use an empty string as an item value, so "no filter" is this sentinel. */
const ALL = 'all'

const DATE_PRESETS = [
  { label: 'Last 7 days', range: (now: Date) => ({ from: startOfDay(subDays(now, 6)), to: endOfDay(now) }) },
  { label: 'Last 30 days', range: (now: Date) => ({ from: startOfDay(subDays(now, 29)), to: endOfDay(now) }) },
  { label: 'This year', range: (now: Date) => ({ from: startOfYear(now), to: endOfDay(now) }) },
] as const

interface SearchFiltersProps {
  /** The filters currently applied (from the URL). The form mirrors them. */
  applied: SearchFormValues
  onSearch: (values: SearchFormValues) => void
  onClear: () => void
  /** True while a search request is running. */
  busy?: boolean
}

export function SearchFilters({ applied, onSearch, onClear, busy = false }: SearchFiltersProps) {
  const { session } = useAuth()
  const moreId = useId()
  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<SearchFormValues>({
    resolver: zodResolver(searchFormSchema),
    defaultValues: applied,
  })

  // Follow the URL when it changes underneath the form (back/forward, a shared
  // link, Clear). Paging does not alter `applied`, so it never wipes a draft.
  const appliedKey = filtersKey(applied)
  useEffect(() => {
    reset(applied)
    // `applied` is rebuilt with every URL parse; its serialised key is its identity.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedKey, reset])

  const majorHead = useWatch({ control, name: 'majorHead' })
  const fromDate = useWatch({ control, name: 'fromDate' })
  const toDate = useWatch({ control, name: 'toDate' })
  const uploadedBy = useWatch({ control, name: 'uploadedBy' })
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []

  // "More filters" stays closed until asked for, but opens itself when it holds an active filter.
  // `null` = the user has not touched the toggle, so the applied filters decide.
  const [moreToggled, setMoreToggled] = useState<boolean | null>(null)
  const moreOpen = moreToggled ?? applied.uploadedBy !== ''
  const moreActive = uploadedBy.trim() !== ''

  function applySaved(values: SearchFormValues) {
    reset(values)
    onSearch(values)
  }

  return (
    <section aria-labelledby={`${moreId}-title`} className="rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
      <div className="flex flex-col gap-3 border-b px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <SlidersHorizontal className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id={`${moreId}-title`} className="text-base font-semibold tracking-tight">
              Filters
            </h2>
            <p className="text-[13px] text-muted-foreground">Refine your search with specific criteria.</p>
          </div>
        </div>
        <SavedFiltersMenu owner={session?.mobileNumber} getCurrent={() => getValues()} onApply={applySaved} />
      </div>

      <form
        onSubmit={handleSubmit(onSearch)}
        onReset={(event) => {
          event.preventDefault()
          reset(EMPTY_FILTERS)
          onClear()
        }}
        noValidate
        className="space-y-4 px-4 py-4 sm:px-5"
        aria-label="Document search filters"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <FormField id="query" label="Search (Keyword)" error={errors.query?.message} className="sm:col-span-2 lg:col-span-6">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="query"
                type="search"
                maxLength={SEARCH_LIMITS.maxQueryLength}
                placeholder="Search across all documents…"
                className="h-9 pl-8"
                {...register('query')}
              />
            </div>
          </FormField>

          <FormField id="majorHead" label="Category" className="lg:col-span-3">
            <Controller
              control={control}
              name="majorHead"
              render={({ field }) => (
                <Select
                  value={field.value || ALL}
                  onValueChange={(v) => {
                    field.onChange(v === ALL ? '' : v)
                    // The old minor head belongs to the old category.
                    setValue('minorHead', '')
                  }}
                >
                  <SelectTrigger id="majorHead" className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All Categories</SelectItem>
                    {MAJOR_HEADS.map((head) => (
                      <SelectItem key={head} value={head}>
                        {head}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            id="minorHead"
            label={majorHead ? MINOR_HEAD_LABEL[majorHead] : 'Name / Department'}
            className="lg:col-span-3"
          >
            <Controller
              control={control}
              name="minorHead"
              render={({ field }) => (
                <Select
                  value={field.value || ALL}
                  onValueChange={(v) => field.onChange(v === ALL ? '' : v)}
                  disabled={!majorHead}
                >
                  <SelectTrigger id="minorHead" className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>{majorHead ? 'All' : 'Select a category first'}</SelectItem>
                    {minorOptions.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField id="fromDate" label="From Date" className="lg:col-span-3">
            <Controller
              control={control}
              name="fromDate"
              render={({ field }) => (
                <DatePickerField
                  id="fromDate"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Select date"
                  toDate={toDate}
                  className="h-9"
                />
              )}
            />
          </FormField>

          <FormField id="toDate" label="To Date" error={errors.toDate?.message} className="lg:col-span-3">
            <Controller
              control={control}
              name="toDate"
              render={({ field }) => (
                <DatePickerField
                  id="toDate"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Select date"
                  fromDate={fromDate}
                  className="h-9"
                  aria-invalid={Boolean(errors.toDate)}
                  aria-describedby="toDate-message"
                />
              )}
            />
          </FormField>

          <FormField id="tags" label="Tags" className="sm:col-span-2 lg:col-span-6">
            <Controller
              control={control}
              name="tags"
              render={({ field }) => (
                <TagAutocompleteInput
                  id="tags"
                  value={field.value}
                  onChange={field.onChange}
                  createLabel="Add tag"
                  placeholder="Search or select tags…"
                  maxTags={SEARCH_LIMITS.maxTags}
                  maxTagLength={SEARCH_LIMITS.maxTagLength}
                  chevron
                />
              )}
            />
          </FormField>
        </div>

        {moreOpen ? (
          <div
            id={`${moreId}-panel`}
            className="grid gap-4 rounded-lg border border-dashed bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-12"
          >
            <FormField
              id="uploadedBy"
              label="Uploaded by"
              hint="Sent to the document service as the uploader; it must match how the service records it."
              className="lg:col-span-6"
            >
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="uploadedBy"
                  maxLength={100}
                  placeholder="Uploader name or ID"
                  autoComplete="off"
                  className="h-9 pl-8"
                  aria-describedby="uploadedBy-message"
                  {...register('uploadedBy')}
                />
              </div>
            </FormField>
            <div className="space-y-1.5 lg:col-span-6">
              <p className="text-sm leading-none font-medium">Quick date range</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick date range">
                {DATE_PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="bg-white"
                    onClick={() => {
                      const { from, to } = preset.range(new Date())
                      setValue('fromDate', from, { shouldDirty: true })
                      setValue('toDate', to, { shouldDirty: true })
                    }}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Fills From Date and To Date. Dates match the document date.</p>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            className="self-start text-primary hover:text-primary"
            aria-expanded={moreOpen}
            aria-controls={`${moreId}-panel`}
            onClick={() => setMoreToggled(!moreOpen)}
          >
            <Plus aria-hidden="true" />
            More Filters
            {moreActive && !moreOpen ? (
              <span className="size-1.5 rounded-full bg-primary" aria-label="a filter is set" />
            ) : null}
            <ChevronDown className={cn('transition-transform', moreOpen && 'rotate-180')} aria-hidden="true" />
          </Button>

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="reset" variant="outline">
              <RefreshCw aria-hidden="true" />
              Clear Filters
            </Button>
            <Button type="submit" className={PRIMARY_GRADIENT} disabled={busy} aria-busy={busy}>
              <Search aria-hidden="true" />
              Search Documents
            </Button>
          </div>
        </div>
      </form>
    </section>
  )
}
