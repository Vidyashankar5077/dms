import { zodResolver } from '@hookform/resolvers/zod'
import { Download, Search, SearchX } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import {
  DatePickerField,
  EmptyState,
  FormField,
  PageHeader,
  PreviewNotice,
  TagInput,
} from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { searchFormSchema, type SearchFormValues } from '@/schemas/search'

/** Radix Select cannot use an empty string as an item value, so "no filter" is this sentinel. */
const ALL = 'all'

const DEFAULT_VALUES: SearchFormValues = {
  query: '',
  majorHead: '',
  minorHead: '',
  tags: [],
  fromDate: undefined,
  toDate: undefined,
}

export default function SearchPage() {
  const {
    control,
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SearchFormValues>({
    resolver: zodResolver(searchFormSchema),
    defaultValues: DEFAULT_VALUES,
  })

  const majorHead = useWatch({ control, name: 'majorHead' })
  const fromDate = useWatch({ control, name: 'fromDate' })
  const toDate = useWatch({ control, name: 'toDate' })
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []

  function onValid() {
    toast.info('Search is not connected yet', {
      description: 'Document search is connected in Phase 4.',
    })
  }

  return (
    <>
      <PageHeader
        title="Search Documents"
        description="Find documents by category, tags and date, then preview or download them."
      />
      <PreviewNotice phase="Phase 4">
        Filters validate input, but no search request is sent yet.
      </PreviewNotice>

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>
            All filters are optional. Combine them to narrow the results.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onValid)} noValidate className="space-y-5">
            <FormField id="query" label="Search" error={errors.query?.message}>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="query"
                  type="search"
                  placeholder="Search remarks, tags, file names…"
                  className="pl-8"
                  {...register('query')}
                />
              </div>
            </FormField>

            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <FormField id="majorHead" label="Category">
                <Controller
                  control={control}
                  name="majorHead"
                  render={({ field }) => (
                    <Select
                      value={field.value || ALL}
                      onValueChange={(v) => {
                        field.onChange(v === ALL ? '' : v)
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

              <FormField
                id="minorHead"
                label={majorHead ? MINOR_HEAD_LABEL[majorHead] : 'Name / Department'}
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
                      <SelectTrigger id="minorHead" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL}>
                          {majorHead ? 'All' : 'Select a category first'}
                        </SelectItem>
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

            <FormField id="tags" label="Tags" hint="Press Enter or comma to add a tag.">
              <Controller
                control={control}
                name="tags"
                render={({ field }) => (
                  <TagInput id="tags" value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => reset(DEFAULT_VALUES)}>
                Clear filters
              </Button>
              <Button type="submit">
                <Search aria-hidden="true" />
                Search
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Results</CardTitle>
          <CardDescription>Run a search to list matching documents.</CardDescription>
          <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
            <Button variant="outline" disabled>
              <Download aria-hidden="true" />
              <span className="hidden sm:inline">Download all as ZIP</span>
              <span className="sm:hidden">ZIP</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={SearchX}
            title="No search run yet"
            description="Choose filters above and select Search. Matching documents will be listed here with preview and download actions."
          />
        </CardContent>
      </Card>
    </>
  )
}
