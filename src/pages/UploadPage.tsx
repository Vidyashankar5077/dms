import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, ImageIcon, UploadCloud, X } from 'lucide-react'
import { useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import {
  DatePickerField,
  FormField,
  PageHeader,
  PreviewNotice,
  TagInput,
} from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { FILE_INPUT_ACCEPT } from '@/constants/fileTypes'
import { MAJOR_HEADS, MINOR_HEAD_LABEL, MINOR_HEADS } from '@/constants/heads'
import { uploadFormSchema, type UploadFormValues } from '@/schemas/upload'
import { formatFileSize } from '@/utils/file'

export default function UploadPage() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const {
    control,
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadFormSchema),
    defaultValues: { minorHead: '', tags: [], remarks: '' },
  })

  const majorHead = useWatch({ control, name: 'majorHead' })
  const file = useWatch({ control, name: 'file' })
  const minorOptions = majorHead ? MINOR_HEADS[majorHead] : []

  function onValid() {
    toast.info('Form is valid', {
      description: 'Uploading to the server is connected in Phase 3.',
    })
  }

  function setFile(next: File | undefined) {
    // RHF models "no file yet" as undefined; zod reports it on submit.
    setValue('file', next as File, { shouldValidate: true, shouldDirty: true })
  }

  return (
    <>
      <PageHeader
        title="Upload Document"
        description="Add a PDF or image and describe it so it can be found later."
      />
      <PreviewNotice phase="Phase 3">
        The form validates input, but nothing is sent to the server yet.
      </PreviewNotice>

      <form onSubmit={handleSubmit(onValid)} noValidate>
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Document details</CardTitle>
              <CardDescription>Fields marked * are required.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <FormField
                id="documentDate"
                label="Document date"
                required
                error={errors.documentDate?.message}
              >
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
                            majorHead
                              ? `Select ${MINOR_HEAD_LABEL[majorHead].toLowerCase()}`
                              : 'Select…'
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
                error={errors.tags?.message}
                hint="Press Enter or comma to add a tag."
                className="sm:col-span-2"
              >
                <Controller
                  control={control}
                  name="tags"
                  render={({ field }) => (
                    <TagInput
                      id="tags"
                      value={field.value}
                      onChange={field.onChange}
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
            <CardContent className="space-y-4">
              <input
                ref={fileInputRef}
                id="file"
                type="file"
                accept={FILE_INPUT_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-describedby="file-message"
                onChange={(e) => {
                  const selected = e.target.files?.[0]
                  if (selected) setFile(selected)
                  e.target.value = ''
                }}
              />
              {file ? (
                <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
                  {file.type === 'application/pdf' ? (
                    <FileText className="size-8 shrink-0 text-destructive" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="size-8 shrink-0 text-primary" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove selected file"
                    onClick={() => setFile(undefined)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-10 text-center transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <UploadCloud className="size-8 text-muted-foreground" aria-hidden="true" />
                  <span className="text-sm font-medium">Click to choose a file</span>
                  <span className="text-xs text-muted-foreground">
                    PDF, JPG, PNG, GIF, WebP or BMP
                  </span>
                </button>
              )}
              {errors.file?.message ? (
                <p id="file-message" role="alert" className="text-sm text-destructive">
                  {errors.file.message}
                </p>
              ) : null}
              {file ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Replace file
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => reset()}>
            Reset
          </Button>
          <Button type="submit">
            <UploadCloud aria-hidden="true" />
            Upload document
          </Button>
        </div>
      </form>
    </>
  )
}
