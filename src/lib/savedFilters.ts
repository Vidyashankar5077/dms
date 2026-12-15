import { z } from 'zod'
import { MAJOR_HEADS } from '@/constants/heads'
import { SEARCH_LIMITS } from '@/constants/search'
import type { SearchFormValues } from '@/schemas/search'
import { fromUrlDate, toUrlDate } from '@/utils/date'
import { hasActiveFilters } from '@/utils/searchParams'

/**
 * Saved filters: named sets of search filters kept in this browser's localStorage, one list per
 * signed-in user (keyed by the session's mobile number, like the offline search cache).
 *
 * There is no server endpoint for this, so nothing leaves the browser. Everything read back is
 * re-validated with Zod: hand-edited, truncated or older data is dropped, never trusted, and no
 * function here throws (private mode and a full disk only make saving report an error).
 */

export const SAVED_FILTERS_LIMIT = 20
export const SAVED_FILTER_NAME_MAX = 40
const STORAGE_PREFIX = 'dms.savedFilters.v1:'

const dayString = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])

const savedFilterSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(SAVED_FILTER_NAME_MAX),
  savedAt: z.number().int().nonnegative(),
  filters: z.object({
    query: z.string().max(SEARCH_LIMITS.maxQueryLength),
    majorHead: z.union([z.literal(''), z.enum(MAJOR_HEADS)]),
    minorHead: z.string().max(100),
    tags: z.array(z.string().min(1).max(SEARCH_LIMITS.maxTagLength)).max(SEARCH_LIMITS.maxTags),
    uploadedBy: z.string().max(100),
    from: dayString,
    to: dayString,
  }),
})

export type SavedFilter = z.infer<typeof savedFilterSchema>

export type SaveFilterError = 'name-required' | 'nothing-to-save' | 'limit-reached' | 'storage-unavailable'
export type SaveFilterResult = { ok: true; list: SavedFilter[] } | { ok: false; error: SaveFilterError }

const storageKey = (owner: string) => `${STORAGE_PREFIX}${owner}`

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // access itself can throw when storage is blocked
  }
}

/** The saved filters of one user, newest first. Invalid entries are skipped. */
export function loadSavedFilters(owner: string | undefined): SavedFilter[] {
  if (!owner) return []
  try {
    const raw = storage()?.getItem(storageKey(owner))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    const list: SavedFilter[] = []
    for (const item of parsed) {
      const result = savedFilterSchema.safeParse(item)
      if (result.success && !seen.has(result.data.id)) {
        seen.add(result.data.id)
        list.push(result.data)
      }
    }
    return list.sort((a, b) => b.savedAt - a.savedAt).slice(0, SAVED_FILTERS_LIMIT)
  } catch {
    return []
  }
}

function persist(owner: string, list: SavedFilter[]): boolean {
  try {
    const store = storage()
    if (!store) return false
    store.setItem(storageKey(owner), JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

function toStored(filters: SearchFormValues): SavedFilter['filters'] {
  return {
    query: filters.query.trim(),
    majorHead: filters.majorHead,
    minorHead: filters.majorHead ? filters.minorHead : '',
    tags: [...filters.tags],
    uploadedBy: filters.uploadedBy.trim(),
    from: filters.fromDate ? toUrlDate(filters.fromDate) : '',
    to: filters.toDate ? toUrlDate(filters.toDate) : '',
  }
}

/** Turns a saved entry back into form values (dates are rebuilt from their day strings). */
export function savedFilterToValues(saved: SavedFilter): SearchFormValues {
  const { filters } = saved
  return {
    query: filters.query,
    majorHead: filters.majorHead,
    minorHead: filters.minorHead,
    tags: [...filters.tags],
    uploadedBy: filters.uploadedBy,
    fromDate: fromUrlDate(filters.from),
    toDate: fromUrlDate(filters.to),
  }
}

/** Saves under `name`. An existing filter with the same name (ignoring case) is replaced. */
export function saveFilter(
  owner: string | undefined,
  name: string,
  filters: SearchFormValues,
  now: number = Date.now(),
): SaveFilterResult {
  const trimmed = name.trim().slice(0, SAVED_FILTER_NAME_MAX)
  if (!trimmed) return { ok: false, error: 'name-required' }
  if (!hasActiveFilters(filters)) return { ok: false, error: 'nothing-to-save' }
  if (!owner) return { ok: false, error: 'storage-unavailable' }

  const current = loadSavedFilters(owner)
  const same = current.find((item) => item.name.toLowerCase() === trimmed.toLowerCase())
  if (!same && current.length >= SAVED_FILTERS_LIMIT) return { ok: false, error: 'limit-reached' }

  const entry: SavedFilter = {
    id: same?.id ?? `sf-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: trimmed,
    savedAt: now,
    filters: toStored(filters),
  }
  const list = [entry, ...current.filter((item) => item.id !== entry.id)]
  return persist(owner, list) ? { ok: true, list } : { ok: false, error: 'storage-unavailable' }
}

/** Removes one saved filter; returns the remaining list (unchanged if storage failed). */
export function deleteSavedFilter(owner: string | undefined, id: string): SavedFilter[] {
  const current = loadSavedFilters(owner)
  if (!owner) return current
  const list = current.filter((item) => item.id !== id)
  return persist(owner, list) ? list : current
}

/** Storage key for a user's list; exported so a `storage` event can be matched to it. */
export const savedFiltersStorageKey = storageKey

/** A short, human summary of what a saved filter contains, e.g. "Professional › HR · invoice · 2 tags". */
export function describeSavedFilter(saved: SavedFilter): string {
  const f = saved.filters
  const parts: string[] = []
  if (f.majorHead) parts.push(f.minorHead ? `${f.majorHead} › ${f.minorHead}` : f.majorHead)
  if (f.query) parts.push(`“${f.query}”`)
  if (f.tags.length > 0) parts.push(f.tags.length === 1 ? `#${f.tags[0]}` : `${f.tags.length} tags`)
  if (f.uploadedBy) parts.push(`by ${f.uploadedBy}`)
  if (f.from || f.to) parts.push(`${f.from || '…'} → ${f.to || '…'}`)
  return parts.join(' · ')
}
