/**
 * File-name helpers shared by single downloads and the ZIP worker. DOM-free.
 */

const FALLBACK_NAME = 'document'
const MAX_NAME_LENGTH = 120
// Characters Windows, macOS or ZIP readers reject or treat specially.
// oxlint-disable-next-line no-control-regex -- control characters are exactly what is being removed
const UNSAFE = /[\\/:*?"<>|\u0000-\u001f\u007f]+/g

/**
 * A safe single file name: no path separators or `..` segments (so a ZIP entry
 * can never escape the extraction folder), no control or reserved characters,
 * no leading/trailing dots or spaces, bounded length.
 */
export function sanitizeFileName(raw: string | undefined): string {
  let name = (raw ?? '').normalize('NFC').replace(UNSAFE, '_').replace(/\s+/g, ' ').trim()
  name = name.replace(/^[. ]+|[. ]+$/g, '')
  if (name.length > MAX_NAME_LENGTH) {
    const dot = name.lastIndexOf('.')
    const extension = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : ''
    name = name.slice(0, MAX_NAME_LENGTH - extension.length) + extension
  }
  return name || FALLBACK_NAME
}

export function hasExtension(name: string): boolean {
  return /\.[A-Za-z0-9]{1,8}$/.test(name)
}

/** Appends `.extension` only when the name has none. */
export function withExtension(name: string, extension: string | undefined): string {
  return !extension || hasExtension(name) ? name : `${name}.${extension}`
}

/**
 * Makes `name` unique within `used` by inserting " (2)", " (3)"… before the
 * extension, case-insensitively (ZIP extraction on Windows/macOS is
 * case-insensitive). Records the result in `used`.
 */
export function uniqueName(name: string, used: Set<string>): string {
  const dot = name.lastIndexOf('.')
  const hasExt = dot > 0 && name.length - dot <= 10
  const stem = hasExt ? name.slice(0, dot) : name
  const extension = hasExt ? name.slice(dot) : ''
  let candidate = name
  for (let n = 2; used.has(candidate.toLowerCase()); n += 1) candidate = `${stem} (${n})${extension}`
  used.add(candidate.toLowerCase())
  return candidate
}

/** The last path segment of a URL, decoded, or undefined if there is none. */
export function fileNameFromUrl(url: string): string | undefined {
  try {
    const segment = new URL(url).pathname.split('/').filter(Boolean).pop()
    if (!segment) return undefined
    return decodeURIComponent(segment)
  } catch {
    return undefined
  }
}
