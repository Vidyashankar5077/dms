import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Paperclip, UploadCloud } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch, type DefaultValues } from 'react-hook-form'
import { DatePickerField, FormField, IconTitle, TagAutocompleteInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { UPLOAD_LIMITS } from '@/constants/upload'
import { CARD_HEADER_DIVIDED, PRIMARY_GRADIENT } from '@/lib/styles'
import { useUploadDocument, useUploads, type UploadItem } from '@/hooks/useUploadDocument'
import { uploadFormSchema, type UploadFormValues } from '@/schemas/upload'
import { FileDropzone } from './FileDropzone'
import { RecentUploads } from './RecentUploads'
import { TagSuggestionsPanel } from './TagSuggestionsPanel'

const EMPTY_VALUES: DefaultValues<UploadFormValues> = {
  documentDate: undefined,
  majorHead: undefined,
  minorHead: '',
  tags: [],
  remarks: '',
  file: undefined,
}

export function UploadForm() {
  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadFormSchema),
    defaultValues: EMPTY_VALUES,
  })

  const majorHead = useWatch({ control, name: 'majorHead' })
  const file = useWatch({ control, name: 'file' })
  const tags = useWatch({ control, name: 'tags' })
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []

  const { upload, cancel, dismiss } = useUploadDocument()
  const uploads = useUploads()
  const hasUploadInFlight = uploads.some((item) => item.status === 'pending')
  // Remounting the fields clears widget-internal state (typed tag text, file input).
  const [formKey, setFormKey] = useState(0)
  const activityRef = useRef<HTMLDivElement>(null)
  // Bumped on each accepted submit; the effect below then moves focus to the activity list.
  const [focusRequest, setFocusRequest] = useState(0)

  useEffect(() => {
    if (focusRequest === 0) return
    // Wait one frame so the new list entry has rendered.
    const frame = requestAnimationFrame(() => activityRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [focusRequest])

  // Closing the tab mid-upload would silently lose it.
  useEffect(() => {
    if (!hasUploadInFlight) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasUploadInFlight])

  /**
   * Optimistic: the upload is listed and the form is emptied straight away, so
   * the next document can be entered while this one is still going up. If it
   * fails, its values are kept in the list ("Retry" / "Edit again").
   */
  function onSubmit(values: UploadFormValues) {
    // A duplicate submit (the same file already uploading) is ignored entirely.
    if (upload(values) === null) return
    reset(EMPTY_VALUES)
    setFormKey((k) => k + 1)
    setFocusRequest((n) => n + 1) // moves focus to the list so the feedback is noticed
  }

  /** Only tags the user explicitly accepted get here; they join the form and are saved with the upload. */
  function acceptSuggestedTags(accepted: string[]) {
    const current = getValues('tags') ?? []
    const have = new Set(current.map((t) => t.toLowerCase()))
    const next = [...current]
    for (const tag of accepted) {
      if (next.length >= UPLOAD_LIMITS.maxTags) break
      if (!have.has(tag.toLowerCase())) {
        have.add(tag.toLowerCase())
        next.push(tag)
      }
    }
    setValue('tags', next, { shouldDirty: true, shouldValidate: true })
  }

  function editAgain(values: UploadFormValues) {
    reset(values)
    setFormKey((k) => k + 1)
  }

  function retry(item: UploadItem) {
    if (upload(item.values) !== null) dismiss(item.mutationId)
  }

  return (
    <>
      <div ref={activityRef} tabIndex={-1} className="outline-none">
        <RecentUploads onCancel={cancel} onRetry={retry} onEdit={editAgain} onDismiss={dismiss} />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <fieldset className="min-w-0" key={formKey}>
          <legend className="sr-only">Document upload</legend>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className={CARD_HEADER_DIVIDED}>
                <CardTitle>
                  <IconTitle icon={FileText}>Document details</IconTitle>
                </CardTitle>
                <CardDescription>Fields marked * are required.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <FormField id="documentDate" label="Document date" required error={errors.documentDate?.message}>
                  <Controller
                    control={control}
                    name="documentDate"
                    render={({ field }) => (
                      <DatePickerField
                        id="documentDate"
                        value={field.value}
                        onChange={field.onChange}
                        aria-invalid={Boolean(errors.documentDate)}
                        aria-describedby="documentDate-message"
                      />
                    )}
                  />
                </FormField>

                <FormField id="majorHead" label="Category" required error={errors.majorHead?.message}>
                  <Controller
                    control={control}
                    name="majorHead"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? ''}
                        onValueChange={(v) => {
                          field.onChange(v)
                          setValue('minorHead', '')
                        }}
                      >
                        <SelectTrigger
                          id="majorHead"
                          className="w-full"
                          aria-invalid={Boolean(errors.majorHead)}
                          aria-describedby="majorHead-message"
                        >
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent>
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
                  required
                  error={errors.minorHead?.message}
                  hint={majorHead ? undefined : 'Choose a category first.'}
                >
                  <Controller
                    control={control}
                    name="minorHead"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange} disabled={!majorHead}>
                        <SelectTrigger
                          id="minorHead"
                          className="w-full"
                          aria-invalid={Boolean(errors.minorHead)}
                          aria-describedby="minorHead-message"
                        >
                          <SelectValue
                            placeholder={
                              majorHead ? `Select ${MINOR_HEAD_LABEL[majorHead].toLowerCase()}` : 'Select…'
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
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

                <FormField
                  id="tags"
                  label="Tags"
                  error={errors.tags?.message ?? errors.tags?.root?.message}
                  hint="Search existing tags or type a new one, then press Enter. New tags are saved with the document."
                  className="sm:col-span-2"
                >
                  <Controller
                    control={control}
                    name="tags"
                    render={({ field }) => (
                      <TagAutocompleteInput
                        id="tags"
                        value={field.value}
                        onChange={field.onChange}
                        maxTags={UPLOAD_LIMITS.maxTags}
                        maxTagLength={UPLOAD_LIMITS.maxTagLength}
                        aria-invalid={Boolean(errors.tags)}
                        aria-describedby="tags-message"
                      />
                    )}
                  />
                </FormField>

                <FormField
                  id="remarks"
                  label="Remarks"
                  error={errors.remarks?.message}
                  hint={`Optional. Up to ${UPLOAD_LIMITS.maxRemarksLength} characters.`}
                  className="sm:col-span-2"
                >
                  <Textarea
                    id="remarks"
                    rows={4}
                    placeholder="Optional notes about this document"
                    aria-invalid={Boolean(errors.remarks)}
                    aria-describedby="remarks-message"
                    {...register('remarks')}
                  />
                </FormField>
              </CardContent>
            </Card>

            <Card className="h-fit">
              <CardHeader className={CARD_HEADER_DIVIDED}>
                <CardTitle>
                  <IconTitle icon={Paperclip}>File</IconTitle>
                </CardTitle>
                <CardDescription>PDF or image files only.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Controller
                  control={control}
                  name="file"
                  render={({ field }) => (
                    <FileDropzone
                      id="file"
                      value={file}
                      onChange={(next) => field.onChange(next)}
                      invalid={Boolean(errors.file)}
                      aria-describedby="file-message"
                    />
                  )}
                />
                {errors.file?.message ? (
                  <p id="file-message" role="alert" className="text-xs text-destructive">
                    {errors.file.message}
                  </p>
                ) : null}
                {file ? (
                  <TagSuggestionsPanel
                    key={`${file.name}:${file.size}:${file.lastModified}`}
                    file={file}
                    tags={tags ?? []}
                    maxTags={UPLOAD_LIMITS.maxTags}
                    maxTagLength={UPLOAD_LIMITS.maxTagLength}
                    onAccept={acceptSuggestedTags}
                  />
                ) : null}
              </CardContent>
            </Card>
          </div>
        </fieldset>

        <div className="mt-5">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset(EMPTY_VALUES)
                setFormKey((k) => k + 1)
              }}
            >
              Reset
            </Button>
            <Button type="submit" className={PRIMARY_GRADIENT}>
              <UploadCloud aria-hidden="true" />
              Upload document
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}
