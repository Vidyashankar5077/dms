import { ACCEPTED_EXTENSIONS, ACCEPTED_MIME_TYPES } from '@/constants/fileTypes'

/**
 * Quick check on the file's declared MIME type and extension. Both come from
 * the file name/OS, so they are trivially spoofable; `sniffFileKind` inspects
 * the actual bytes. Neither replaces server-side validation.
 */
export function isAllowedFile(file: File): boolean {
  const name = file.name.toLowerCase()
  const hasAllowedExtension = ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))
  if (file.type) {
    return ACCEPTED_MIME_TYPES.includes(file.type) && hasAllowedExtension
  }
  return hasAllowedExtension
}

export type FileKind = 'pdf' | 'image'

const ascii = (bytes: Uint8Array, start: number, text: string): boolean =>
  text.split('').every((char, i) => bytes[start + i] === char.charCodeAt(0))

async function readHead(file: Blob, length: number): Promise<Uint8Array> {
  const head = file.slice(0, length)
  if (typeof head.arrayBuffer === 'function') return new Uint8Array(await head.arrayBuffer())
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(head)
  })
}

/**
 * Identifies a PDF or a supported image from its leading bytes ("magic
 * numbers"), so a renamed file (e.g. `malware.exe` -> `invoice.pdf`) is
 * rejected even though its name and declared type look fine.
 */
export async function sniffFileKind(file: Blob): Promise<FileKind | null> {
  const bytes = await readHead(file, 1024)

  // PDF: "%PDF-" may be preceded by a few bytes of junk, but within the first 1 KB.
  const pdfMarker = [0x25, 0x50, 0x44, 0x46, 0x2d]
  for (let i = 0; i + pdfMarker.length <= bytes.length; i += 1) {
    if (pdfMarker.every((b, j) => bytes[i + j] === b)) return 'pdf'
  }

  const isPng = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const isGif = ascii(bytes, 0, 'GIF87a') || ascii(bytes, 0, 'GIF89a')
  const isWebp = ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')
  const isBmp = ascii(bytes, 0, 'BM')

  return isPng || isJpeg || isGif || isWebp || isBmp ? 'image' : null
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB'] as const
  let size = bytes / 1024
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unit]}`
}
