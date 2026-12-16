import type { DocumentRecord } from '@/adapters/searchAdapters'
import { env } from '@/config/env'
import { FILE_PROXY_HOST, FILE_PROXY_PREFIX } from '@/constants/fileProxy'
import { demoExtensionFor, demoKindFor, demoSpecFor, type DemoKind, type DemoSpec } from '@/demo/demoFiles'
import { fileNameFromUrl, sanitizeFileName } from '@/utils/fileName'

/**
 * Where a result row's file comes from.
 *
 *  - `remote`: a URL taken from the search response (only when the field that
 *    holds it is configured: `VITE_SEARCH_FILE_URL_KEY`, default `file_url`).
 *  - `demo`: a file GENERATED IN THE BROWSER for a row that has no real file.
 *    It is not the document the server stores. Used only when the user turns
 *    the labelled demo mode on.
 *  - `unavailable`: nothing can be previewed or downloaded for this row.
 */
export type FileSource =
  | { kind: 'remote'; url: string; fileName: string }
  | { kind: 'demo'; spec: DemoSpec; demoKind: DemoKind; fileName: string }
  | { kind: 'unavailable'; reason: UnavailableReason }

export type UnavailableReason =
  | 'not-provided' // the response has no file URL field (or it is empty for this row)
  | 'invalid-url' // present, but not an http(s) URL
  | 'relative-url' // relative, and no VITE_FILE_BASE_URL to resolve it against

export const UNAVAILABLE_MESSAGE: Record<UnavailableReason, string> = {
  'not-provided': 'The search response does not include a file location for this document.',
  'invalid-url': 'This document’s file location is not a valid web address.',
  'relative-url': 'This document’s file location is relative and no file base URL is configured.',
}

export type UrlResolution = { ok: true; url: string } | { ok: false; reason: UnavailableReason }

/**
 * Validates a file URL taken from a response. Only http(s) is accepted, so
 * `javascript:`, `data:` and `blob:` values from the server can never be
 * fetched, navigated to or put in a link.
 */
export function resolveFileUrl(raw: string | undefined, baseUrl: string | undefined): UrlResolution {
  const text = raw?.trim()
  if (!text) return { ok: false, reason: 'not-provided' }

  const isAbsolute = /^[a-z][a-z0-9+.-]*:/i.test(text) || text.startsWith('//')
  if (!isAbsolute && !baseUrl) return { ok: false, reason: 'relative-url' }

  try {
    const url = new URL(text, baseUrl)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? { ok: true, url: url.href }
      : { ok: false, reason: 'invalid-url' }
  } catch {
    return { ok: false, reason: 'invalid-url' }
  }
}

/**
 * Routes a URL on the document bucket through the app's own origin (see `constants/fileProxy`),
 * so the browser may read the bytes. Every other URL is returned unchanged.
 */
export function proxiedFileUrl(url: string, origin: string | undefined = globalThis.location?.origin): string {
  if (!origin) return url
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' || parsed.hostname !== FILE_PROXY_HOST || parsed.port !== '') return url
  return `${origin}${FILE_PROXY_PREFIX}${parsed.pathname}${parsed.search}`
}

export interface FileSourceOptions {
  demoEnabled: boolean
  baseUrl?: string | undefined
}

/** Display title of a row; also the base of a generated file name. */
export function rowTitle(row: DocumentRecord): string {
  return row.fileName ?? row.remarks ?? 'Untitled document'
}

export function getFileSource(
  row: DocumentRecord,
  { demoEnabled, baseUrl = env.fileBaseUrl }: FileSourceOptions,
): FileSource {
  const resolved = resolveFileUrl(row.fileUrl, baseUrl)
  if (resolved.ok) {
    const fileName = sanitizeFileName(row.fileName ?? fileNameFromUrl(resolved.url) ?? rowTitle(row))
    return { kind: 'remote', url: proxiedFileUrl(resolved.url), fileName }
  }
  if (demoEnabled) {
    const spec = demoSpecFor(row)
    const demoKind = demoKindFor(row.key)
    // The extension is set here, not inferred later: a CSV has no magic bytes for the ZIP worker to detect.
    const extension = demoExtensionFor(demoKind)
    const base = sanitizeFileName(`Demo ${rowTitle(row)}`)
    const fileName = base.toLowerCase().endsWith(`.${extension}`) ? base : `${base}.${extension}`
    return { kind: 'demo', spec, demoKind, fileName }
  }
  return { kind: 'unavailable', reason: resolved.reason }
}

export function isAccessible(source: FileSource): boolean {
  return source.kind !== 'unavailable'
}

/** Stable identity for caching the loaded bytes of a source. */
export function sourceCacheKey(source: FileSource): string {
  if (source.kind === 'remote') return `remote:${source.url}`
  if (source.kind === 'demo') return `demo:${source.spec.key}`
  return 'unavailable'
}
