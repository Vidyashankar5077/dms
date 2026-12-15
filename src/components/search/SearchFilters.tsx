import { zodResolver } from '@hookform/resolvers/zod'
import { Search, SlidersHorizontal } from 'lucide-react'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { DatePickerField, FormField, IconTitle, TagAutocompleteInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { CARD_HEADER_DIVIDED, PRIMARY_GRADIENT } from '@/lib/styles'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { SEARCH_LIMITS } from '@/constants/search'
import { searchFormSchema, type SearchFormValues } from '@/schemas/search'
import { EMPTY_FILTERS, filtersKey } from '@/utils/searchParams'

/** Radix Select cannot use an empty string as an item value, so "no filter" is this sentinel. */
const ALL = 'all'

interface SearchFiltersProps {
  /** The filters currently applied (from the URL). The form mirrors them. */
  applied: SearchFormValues
  onSearch: (values: SearchFormValues) => void
  onClear: () => void
  /** True while a search request is running. */
  busy?: boolean
}

export function SearchFilters({ applied, onSearch, onClear, busy = false }: SearchFiltersProps) {
  const {
    control,
    register,
    handleSubmit,
    setValue,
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
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []

  return (
    <Card>
      <CardHeader className={CARD_HEADER_DIVIDED}>
        <CardTitle>
          <IconTitle icon={SlidersHorizontal}>Filters</IconTitle>
        </CardTitle>
        <CardDescription>All filters are optional. Combine them to narrow the results.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={handleSubmit(onSearch)}
          onReset={(event) => {
            event.preventDefault()
            reset(EMPTY_FILTERS)
            onClear()
          }}
          noValidate
          className="space-y-4"
          aria-label="Document search filters"
        >
          <FormField id="query" label="Search" error={errors.query?.message}>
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
                className="pl-8"
                {...register('query')}
              />
            </div>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <FormField id="majorHead" label="Category">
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
                    <SelectTrigger id="majorHead" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>All categories</SelectItem>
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

            <FormField id="minorHead" label={majorHead ? MINOR_HEAD_LABEL[majorHead] : 'Name / Department'}>
              <Controller
                control={control}
                name="minorHead"
                render={({ field }) => (
                  <Select
                    value={field.value || ALL}
                    onValueChange={(v) => field.onChange(v === ALL ? '' : v)}
                    disabled={!majorHead}
                  >
                    <SelectTrigger id="minorHead" className="w-full">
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

            <FormField id="fromDate" label="From date">
              <Controller
                control={control}
                name="fromDate"
                render={({ field }) => (
                  <DatePickerField
                    id="fromDate"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Any date"
                    toDate={toDate}
                  />
                )}
              />
            </FormField>

            <FormField id="toDate" label="To date" error={errors.toDate?.message}>
              <Controller
                control={control}
                name="toDate"
                render={({ field }) => (
                  <DatePickerField
                    id="toDate"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Any date"
                    fromDate={fromDate}
                    aria-invalid={Boolean(errors.toDate)}
                    aria-describedby="toDate-message"
                  />
                )}
              />
            </FormField>
          </div>

          <FormField id="tags" label="Tags" hint="Pick an existing tag or type your own, then press Enter.">
            <Controller
              control={control}
              name="tags"
              render={({ field }) => (
                <TagAutocompleteInput
                  id="tags"
                  value={field.value}
                  onChange={field.onChange}
                  createLabel="Add tag"
                  placeholder="Search tags…"
                  maxTags={SEARCH_LIMITS.maxTags}
                  maxTagLength={SEARCH_LIMITS.maxTagLength}
                />
              )}
            />
          </FormField>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="reset" variant="outline">
              Clear filters
            </Button>
            <Button type="submit" className={PRIMARY_GRADIENT} disabled={busy} aria-busy={busy}>
              <Search aria-hidden="true" />
              Search
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
