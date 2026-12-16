import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, FileText, FolderOpen, Info, Paperclip, RotateCcw, UploadCloud } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch, type DefaultValues } from 'react-hook-form'
import { DatePickerField, FormField, InfoTip, TagAutocompleteInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ACCEPTED_EXTENSIONS } from '@/constants/fileTypes'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { UPLOAD_LIMITS } from '@/constants/upload'
import { PRIMARY_GRADIENT } from '@/lib/styles'
import { cn } from '@/lib/utils'
import { useUploadDocument, useUploads, type UploadItem } from '@/hooks/useUploadDocument'
import { uploadFormSchema, type UploadFormValues } from '@/schemas/upload'
import { formatFileSize } from '@/utils/file'
import { FileDropzone, type FileStatus } from './FileDropzone'
import { RecentUploads } from './RecentUploads'
import { SectionHeading } from './SectionHeading'
import { TagSuggestionsPanel } from './TagSuggestionsPanel'

const EMPTY_VALUES: DefaultValues<UploadFormValues> = {
  documentDate: undefined,
  majorHead: undefined,
  minorHead: '',
  tags: [],
  remarks: '',
  file: undefined,
}

/** Shared by every field so the controls line up: taller than the app default, as in the design. */
const CONTROL_HEIGHT = 'h-11'
const SELECT_TRIGGER = 'w-full px-3 data-[size=default]:h-11'

/** "PDF, JPG, JPEG, …" from the same list the file input accepts, so the hint never drifts from the rules. */
const SUPPORTED_FORMATS = ACCEPTED_EXTENSIONS.map((ext) => ext.slice(1).toUpperCase()).join(', ')

export function UploadForm() {
  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    trigger,
    clearErrors,
    formState: { errors },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadFormSchema),
    defaultValues: EMPTY_VALUES,
  })

  const majorHead = useWatch({ control, name: 'majorHead' })
  const file = useWatch({ control, name: 'file' })
  const tags = useWatch({ control, name: 'tags' })
  const remarks = useWatch({ control, name: 'remarks' })
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []
  const remarksLength = remarks?.length ?? 0
  const remarksTooLong = remarksLength > UPLOAD_LIMITS.maxRemarksLength

  const { upload, cancel, dismiss } = useUploadDocument()
  const uploads = useUploads()
  const hasUploadInFlight = uploads.some((item) => item.status === 'pending')
  // Remounting the fields clears widget-internal state (typed tag text, file input).
  const [formKey, setFormKey] = useState(0)
  const activityRef = useRef<HTMLDivElement>(null)
  // Bumped on each accepted submit; the effect below then moves focus to the activity list.
  const [focusRequest, setFocusRequest] = useState(0)

  // The file is checked (type, size, then its actual bytes) the moment it is chosen, so the
  // file card can say "Ready to upload" or explain the problem without waiting for submit.
  const [checkedFile, setCheckedFile] = useState<File>()
  const fileStatus: FileStatus | undefined = !file
    ? undefined
    : checkedFile !== file
      ? 'checking'
      : errors.file
        ? 'invalid'
        : 'ready'

  useEffect(() => {
    if (!file) {
      clearErrors('file') // a stale "invalid file" message must not outlive the file
      return
    }
    let superseded = false
    void trigger('file').then(() => {
      if (!superseded) setCheckedFile(file)
    })
    return () => {
      superseded = true
    }
  }, [file, trigger, clearErrors])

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
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
            <Card>
              <SectionHeading
                icon={FileText}
                title="Document Details"
                description="Provide the document information and classification."
              />
              <CardContent className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
                <FormField id="documentDate" label="Document Date" required error={errors.documentDate?.message}>
                  <Controller
                    control={control}
                    name="documentDate"
                    render={({ field }) => (
                      <DatePickerField
                        id="documentDate"
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Select document date"
                        className={cn(CONTROL_HEIGHT, 'px-3 shadow-xs')}
                        trailingIcon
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
                          className={SELECT_TRIGGER}
                          aria-invalid={Boolean(errors.majorHead)}
                          aria-describedby="majorHead-message"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <FolderOpen className="size-4 text-muted-foreground" aria-hidden="true" />
                            <SelectValue className="truncate" placeholder="Select category" />
                          </span>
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
                          className={SELECT_TRIGGER}
                          aria-invalid={Boolean(errors.minorHead)}
                          aria-describedby="minorHead-message"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
                            <SelectValue
                              className="truncate"
                              placeholder={
                                majorHead
                                  ? `Select ${MINOR_HEAD_LABEL[majorHead].toLowerCase()}`
                                  : 'Select name / department'
                              }
                            />
                          </span>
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
                  labelAddon={
                    <InfoTip label="About tags">
                      Search existing tags or type a new one, then press Enter. New tags are saved with the document.
                    </InfoTip>
                  }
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
                        className="min-h-11 px-3"
                        chevron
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
                  className="sm:col-span-2"
                >
                  <div className="relative">
                    <FileText
                      className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Textarea
                      id="remarks"
                      rows={4}
                      placeholder="Optional notes about this document…"
                      aria-invalid={Boolean(errors.remarks) || remarksTooLong}
                      aria-describedby="remarks-message remarks-count"
                      className="min-h-28 resize-y py-3 pr-3 pl-10"
                      {...register('remarks')}
                    />
                  </div>
                  <p
                    id="remarks-count"
                    className={cn(
                      'text-right text-xs tabular-nums',
                      remarksTooLong ? 'font-medium text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    <span className="sr-only">Characters used: </span>
                    {remarksLength} / {UPLOAD_LIMITS.maxRemarksLength}
                  </p>
                </FormField>
              </CardContent>
            </Card>

            <Card className="lg:sticky lg:top-20">
              <SectionHeading icon={Paperclip} title="Upload File" description="PDF or image files only." />
              <CardContent className="gap-4">
                <Controller
                  control={control}
                  name="file"
                  render={({ field }) => (
                    <FileDropzone
                      id="file"
                      value={file}
                      onChange={(next) => field.onChange(next)}
                      status={fileStatus}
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
                <div className="flex items-start gap-2.5 text-xs text-muted-foreground">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    Supported formats: {SUPPORTED_FORMATS}
                    <br />
                    Max file size: {formatFileSize(UPLOAD_LIMITS.maxFileBytes)}
                  </p>
                </div>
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

        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className={cn(CONTROL_HEIGHT, 'px-6 font-semibold')}
            onClick={() => {
              reset(EMPTY_VALUES)
              setFormKey((k) => k + 1)
            }}
          >
            <RotateCcw aria-hidden="true" />
            Reset
          </Button>
          <Button type="submit" className={cn(PRIMARY_GRADIENT, CONTROL_HEIGHT, 'px-6 font-semibold')}>
            <UploadCloud aria-hidden="true" />
            Upload Document
          </Button>
        </div>
      </form>
    </>
  )
}
