import { FileText, Image as ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FileKind } from '@/utils/file'

/** Square tile showing what kind of file a row is (PDF / image), or a neutral document when unknown. */
export function FileTypeBadge({ kind, className }: { kind: FileKind | undefined; className?: string }) {
  const label = kind === 'pdf' ? 'PDF file' : kind === 'image' ? 'Image file' : 'Document'
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        'flex size-9 shrink-0 flex-col items-center justify-center rounded-lg',
        kind === 'pdf' && 'bg-red-50 text-red-600 ring-1 ring-red-100',
        kind === 'image' && 'bg-sky-50 text-sky-600 ring-1 ring-sky-100',
        !kind && 'bg-indigo-50 text-indigo-500 ring-1 ring-indigo-100',
        className,
      )}
    >
      {kind === 'pdf' ? (
        <>
          <FileText className="size-4" aria-hidden="true" />
          <span className="-mt-0.5 text-[8px] leading-none font-bold">PDF</span>
        </>
      ) : kind === 'image' ? (
        <ImageIcon className="size-[18px]" aria-hidden="true" />
      ) : (
        <FileText className="size-[18px]" aria-hidden="true" />
      )}
    </span>
  )
}
