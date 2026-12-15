import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, UploadCloud } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch, type DefaultValues } from 'react-hook-form'
import { toast } from 'sonner'
import {
  ApiErrorAlert,
  DatePickerField,
  FormField,
  Spinner,
  TagAutocompleteInput,
} from '@/components/common'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { UPLOAD_LIMITS } from '@/constants/upload'
import { useUploadDocument } from '@/hooks/useUploadDocument'
import { uploadFormSchema, type UploadFormValues } from '@/schemas/upload'
import { FileDropzone } from './FileDropzone'
import { UploadProgressBar } from './UploadProgressBar'

const EMPTY_VALUES: DefaultValues<UploadFormValues> = {
  documentDate: undefined,
  majorHead: undefined,
  minorHead: '',
  tags: [],
  remarks: '',
  file: undefined,
}

interface UploadedSummary {
  fileName: string
  tagCount: number
}

export function UploadForm() {
  const {
    control,
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadFormSchema),
    defaultValues: EMPTY_VALUES,
  })

  const majorHead = useWatch({ control, name: 'majorHead' })
  const file = useWatch({ control, name: 'file' })
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []

  const { upload, cancel, reset: resetMutation, progress, isPending, error } = useUploadDocument()
  const [uploaded, setUploaded] = useState<UploadedSummary | null>(null)
  // Remounting the fields clears widget-internal state (typed tag text, file input).
  const [formKey, setFormKey] = useState(0)
  const successRef = useRef<HTMLDivElement>(null)

  // Move focus to the confirmation so keyboard/screen-reader users notice it.
  useEffect(() => {
    if (uploaded) successRef.current?.focus()
  }, [uploaded])

  // Closing the tab mid-upload would silently lose it.
  useEffect(() => {
    if (!isPending) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isPending])

  function onSubmit(values: UploadFormValues) {
    const started = upload(values, {
      onSuccess: () => {
        setUploaded({ fileName: values.file.name, tagCount: values.tags.length })
        toast.success('Document uploaded', { description: values.file.name })
        reset(EMPTY_VALUES)
        setFormKey((k) => k + 1)
      },
    })
    // A duplicate submit (upload already running) is ignored entirely.
    if (started) setUploaded(null)
  }

  return (
    <>
      {uploaded ? (
        <div ref={successRef} tabIndex={-1} className="mb-6 outline-none">
          <Alert className="border-success/40 bg-success/10">
            <CheckCircle2 className="text-success" aria-hidden="true" />
            <AlertTitle>Upload complete</AlertTitle>
            <AlertDescription>
              “{uploaded.fileName}” was uploaded
              {uploaded.tagCount > 0 ? ` with ${uploaded.tagCount} tag${uploaded.tagCount === 1 ? '' : 's'}` : ''}.
              The form is ready for another document.
            </AlertDescription>
          </Alert>
        </div>
      ) : null}

      {error ? (
        <div className="mb-6">
          <ApiErrorAlert error={error} title="Upload failed" />
          <p className="mt-2 text-sm text-muted-foreground">Your entries are kept. Fix the problem and upload again.</p>
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={isPending}>
        <fieldset disabled={isPending} className="min-w-0" key={formKey}>
          <legend className="sr-only">Document upload</legend>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Document details</CardTitle>
                <CardDescription>Fields marked * are required.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5 sm:grid-cols-2">
                <FormField id="documentDate" label="Document date" required error={errors.documentDate?.message}>
                  <Controller
                    control={control}
                    name="documentDate"
                    render={({ field }) => (
                      <DatePickerField
                        id="documentDate"
                        value={field.value}
                        onChange={field.onChange}
                        disabled={isPending}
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
                      <Select value={field.value} onValueChange={field.onChange} disabled={!majorHead || isPending}>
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
                        disabled={isPending}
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
              <CardHeader>
                <CardTitle>File</CardTitle>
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
                      disabled={isPending}
                      invalid={Boolean(errors.file)}
                      aria-describedby="file-message"
                    />
                  )}
                />
                {errors.file?.message ? (
                  <p id="file-message" role="alert" className="text-sm text-destructive">
                    {errors.file.message}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </fieldset>

        <div className="mt-6 space-y-3">
          {progress ? <UploadProgressBar progress={progress} fileName={file?.name} onCancel={cancel} /> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                reset(EMPTY_VALUES)
                setFormKey((k) => k + 1)
                setUploaded(null)
                resetMutation()
              }}
            >
              Reset
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Spinner /> : <UploadCloud aria-hidden="true" />}
              {isPending ? 'Uploading…' : 'Upload document'}
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}
