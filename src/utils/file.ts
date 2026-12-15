import { ACCEPTED_EXTENSIONS, ACCEPTED_MIME_TYPES } from '@/constants/fileTypes'

/**
 * Client-side convenience check only; the server's own validation is unknown.
 * Accepts a file when its MIME type OR extension is on the allow-list, and
 * rejects it when the browser reports a MIME type that is clearly not allowed.
 */
export function isAllowedFile(file: File): boolean {
  const name = file.name.toLowerCase()
  const hasAllowedExtension = ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))
  if (file.type) {
    return ACCEPTED_MIME_TYPES.includes(file.type) && hasAllowedExtension
  }
  return hasAllowedExtension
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
