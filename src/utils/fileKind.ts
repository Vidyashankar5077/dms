import type { FileKind } from '@/utils/file'

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'])

/**
 * The kind of file a name or URL points to, judged by its extension only, or `undefined` when it has
 * no recognised one. It never guesses: the search API does not say what a file is, so a row with
 * no file name or URL simply has no known kind.
 */
export function fileKindFromName(nameOrUrl: string | undefined): FileKind | undefined {
  if (!nameOrUrl) return undefined
  const path = nameOrUrl.split(/[?#]/, 1)[0] ?? ''
  const dot = path.lastIndexOf('.')
  if (dot < 0 || dot === path.length - 1) return undefined
  const extension = path.slice(dot + 1).toLowerCase()
  if (extension === 'pdf') return 'pdf'
  return IMAGE_EXTENSIONS.has(extension) ? 'image' : undefined
}
