import { AlertCircle, CheckCircle2, FileText, FolderOpen, Loader2, UploadCloud, X } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FILE_INPUT_ACCEPT } from '@/constants/fileTypes'
import { cn } from '@/lib/utils'
import { formatFileSize } from '@/utils/file'

/** What the form knows about the selected file: being checked, passed validation, or failed it. */
export type FileStatus = 'checking' | 'ready' | 'invalid'

interface FileDropzoneProps {
  value: File | undefined
  onChange: (file: File | undefined) => void
  id?: string
  disabled?: boolean
  invalid?: boolean
  /** Shown on the selected file. Defaults to "ready" because validation lives in the form, not here. */
  status?: FileStatus
  'aria-describedby'?: string
}

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files')

/**
 * Object URL for an image preview, revoked when the file changes or unmounts.
 * Creating/revoking an object URL synchronises React with an external browser
 * resource, which is what effects are for, so the lint heuristic is silenced.
 */
function useImagePreview(file: File | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      // oxlint-disable-next-line react/set-state-in-effect
      setUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(file)
    // oxlint-disable-next-line react/set-state-in-effect
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])
  return url
}

const STATUS_VIEW: Record<FileStatus, { label: string; className: string; icon: typeof CheckCircle2 }> = {
  checking: { label: 'Checking file…', className: 'text-muted-foreground', icon: Loader2 },
  ready: { label: 'Ready to upload', className: 'text-success', icon: CheckCircle2 },
  invalid: { label: 'This file can’t be uploaded', className: 'text-destructive', icon: AlertCircle },
}

/**
 * Single-file drag-and-drop area; the whole empty zone opens the file picker, and
 * "Browse Files" is the keyboard-accessible control. It only selects the file:
 * type, size and content validation lives in the form schema so the same rules
 * apply however the file arrives.
 */
export function FileDropzone({ value, onChange, id, disabled, invalid, status = 'ready', ...aria }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const preview = useImagePreview(value)

  // Dropping a file slightly outside the zone would make the browser navigate
  // to it and discard the form; swallow file drags everywhere on the page.
  useEffect(() => {
    const block = (e: globalThis.DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault()
    }
    window.addEventListener('dragover', block)
    window.addEventListener('drop', block)
    return () => {
      window.removeEventListener('dragover', block)
      window.removeEventListener('drop', block)
    }
  }, [])

  function pick(files: FileList | null | undefined) {
    const list = files ? Array.from(files) : []
    const first = list[0]
    if (!first) return
    if (list.length > 1) {
      toast.info('Only one file can be uploaded at a time', { description: `Using “${first.name}”.` })
    }
    onChange(first)
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    if (!hasFiles(e)) return
    e.preventDefault()
    setDragging(false)
    if (disabled) return
    pick(e.dataTransfer.files)
  }

  /** Clicking anywhere on the empty zone (including "Browse Files") opens the picker once. */
  function onZoneClick(e: MouseEvent<HTMLDivElement>) {
    if (value || disabled || e.target === inputRef.current) return
    inputRef.current?.click()
  }

  const view = STATUS_VIEW[status]
  const StatusIcon = view.icon

  return (
    <div
      role="group"
      aria-label="Document file"
      aria-describedby={aria['aria-describedby']}
      onClick={onZoneClick}
      onDragEnter={(e) => {
        if (hasFiles(e) && !disabled) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragOver={(e) => {
        if (hasFiles(e)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={onDrop}
      className={cn(
        'rounded-xl border-2 transition-colors',
        value
          ? cn(
              'border-solid',
              status === 'ready' && 'border-success/40 bg-success/5',
              status === 'checking' && 'border-primary/30 bg-primary/5',
              status === 'invalid' && 'border-destructive/50 bg-destructive/5',
            )
          : cn(
              'border-dashed bg-linear-to-b from-primary/[0.03] to-primary/[0.07]',
              !disabled && 'cursor-pointer hover:border-primary/60 hover:bg-primary/[0.07]',
              dragging ? 'border-primary bg-primary/10' : 'border-primary/30',
              invalid && !dragging && 'border-destructive/60',
            ),
        disabled && 'opacity-60',
      )}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={FILE_INPUT_ACCEPT}
        disabled={disabled}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = '' // allow re-selecting the same file after removing it
        }}
      />

      {value ? (
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            {preview ? (
              <img src={preview} alt="" className="size-12 shrink-0 rounded-lg border bg-background object-cover" />
            ) : (
              <span className="flex size-12 shrink-0 items-center justify-center rounded-lg border bg-background">
                <FileText className="size-6 text-destructive" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold" title={value.name}>
                {value.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatFileSize(value.size)}
                {value.type ? ` · ${value.type}` : ''}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label="Remove selected file"
              onClick={() => onChange(undefined)}
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className={cn('flex items-center gap-1.5 text-[13px] font-medium', view.className)}>
              <StatusIcon className={cn('size-4', status === 'checking' && 'animate-spin')} aria-hidden="true" />
              {view.label}
            </p>
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
              Replace file
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center sm:py-14">
          <UploadCloud
            className={cn('mb-2 size-14 stroke-[1.5]', dragging ? 'text-primary' : 'text-primary/80')}
            aria-hidden="true"
          />
          <p className="text-base font-semibold">{dragging ? 'Drop the file to select it' : 'Drag & drop a file here'}</p>
          <p className="text-[13px] text-muted-foreground">or click to browse</p>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className="mt-3 h-10 px-5 font-semibold text-primary shadow-sm hover:text-primary"
          >
            <FolderOpen aria-hidden="true" />
            Browse Files
          </Button>
        </div>
      )}
    </div>
  )
}
