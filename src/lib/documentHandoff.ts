import { documentRecordSchema, type DocumentRecord } from '@/schemas/api/search'

/**
 * The API has no "get one document" endpoint, so the details page is handed the
 * row the user clicked. It travels in router state and is mirrored here so a
 * refresh keeps working. Session storage is per tab and is cleared when the tab
 * closes; the row is re-validated on read.
 */
const STORAGE_KEY = 'dms.document-detail'

export function stashDocument(row: DocumentRecord): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(row))
  } catch {
    // Storage unavailable (private mode / quota): router state still carries the row.
  }
}

export function readStashedDocument(): DocumentRecord | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = documentRecordSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** The row carried in router state, if it is a valid one. */
export function documentFromState(state: unknown): DocumentRecord | null {
  if (typeof state !== 'object' || state === null || !('document' in state)) return null
  const parsed = documentRecordSchema.safeParse((state as { document: unknown }).document)
  return parsed.success ? parsed.data : null
}
