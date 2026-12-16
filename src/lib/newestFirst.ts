import type { DocumentRecord } from '@/schemas/api/search'

/**
 * Puts the most recently uploaded document first.
 *
 * The server returns rows oldest-first (a new upload lands on the LAST page) and has no sort
 * option, so `searchDocuments` reads pages from the end of the result set and reverses each one
 * with this function. The reversal alone is right whenever the server order is oldest-first; the
 * sort on top of it also fixes a window whose rows are not in strict upload order.
 *
 * A sort key is used only when EVERY row in the window has one, so a window with partly missing
 * data is never ordered by an inconsistent comparison:
 *  1. `uploadedAt` (the server's `upload_time`), when every row has a parseable value;
 *  2. the numeric document id, as a tie-breaker (or as the only key) when every row has one.
 * Rows that compare equal keep the reversed order. The input is not modified.
 */
export function sortNewestFirst(rows: readonly DocumentRecord[]): DocumentRecord[] {
  const reversed = rows
    .map((row, index) => ({
      row,
      index,
      time: row.uploadedAt ? Date.parse(row.uploadedAt) : Number.NaN,
      id: row.id !== undefined && row.id.trim() !== '' ? Number(row.id) : Number.NaN,
    }))
    .reverse()

  const useTime = reversed.every((entry) => Number.isFinite(entry.time))
  const useId = reversed.every((entry) => Number.isFinite(entry.id))

  reversed.sort((a, b) => {
    if (useTime && a.time !== b.time) return b.time - a.time
    if (useId && a.id !== b.id) return b.id - a.id
    return 0 // Array.prototype.sort is stable: equal rows keep the reversed order
  })
  return reversed.map((entry) => entry.row)
}
