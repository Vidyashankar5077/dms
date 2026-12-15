import { FileText, UploadCloud, X } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FILE_INPUT_ACCEPT } from '@/constants/fileTypes'
import { UPLOAD_LIMITS } from '@/constants/upload'
import { cn } from '@/lib/utils'
import { formatFileSize } from '@/utils/file'

interface FileDropzoneProps {
  value: File | undefined
  onChange: (file: File | undefined) => void
  id?: string
  disabled?: boolean
  invalid?: boolean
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

/**
 * Single-file drag-and-drop area with a keyboard-accessible "Browse" button.
 * It only selects the file; type, size and content validation lives in the
 * form schema so the same rules apply however the file arrives.
 */
export function FileDropzone({ value, onChange, id, disabled, invalid, ...aria }: FileDropzoneProps) {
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

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!value && !disabled && (e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
      e.preventDefault()
      inputRef.current?.click()
    }
  }

  return (
    <div
      role="group"
      aria-label="Document file"
      aria-describedby={aria['aria-describedby']}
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
      onKeyDown={onKeyDown}
      tabIndex={value || disabled ? -1 : 0}
      className={cn(
        'rounded-lg border-2 border-dashed transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        dragging ? 'border-primary bg-primary/5' : 'border-border',
        invalid && !dragging && 'border-destructive/60',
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
        <div className="flex items-center gap-3 p-3">
          {preview ? (
            <img src={preview} alt="" className="size-11 shrink-0 rounded-md border object-cover" />
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted">
              <FileText className="size-5 text-destructive" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium" title={value.name}>
              {value.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(value.size)}
              {value.type ? ` · ${value.type}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
              Replace
            </Button>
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
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
          <UploadCloud
            className={cn('size-7', dragging ? 'text-primary' : 'text-muted-foreground')}
            aria-hidden="true"
          />
          <p className="text-[13px] font-medium">{dragging ? 'Drop the file to select it' : 'Drag and drop a file here'}</p>
          <p className="text-xs text-muted-foreground">
            PDF or image, up to {formatFileSize(UPLOAD_LIMITS.maxFileBytes)}
          </p>
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
            Browse files
          </Button>
        </div>
      )}
    </div>
  )
}
