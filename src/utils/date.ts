import { format, isValid, parse, parseISO } from 'date-fns'

/**
 * Date format of the upload's `document_date`: `DD-MM-YYYY`, as in the Postman example
 * ("12-02-2024"). Consistent with the live API (2026-12-16): stored documents come back with
 * dates such as `2024-02-12T00:00:00` for that kind of input.
 */
export const API_DATE_FORMAT = 'dd-MM-yyyy'

export function formatApiDate(date: Date): string {
  return format(date, API_DATE_FORMAT)
}

/**
 * Date format of the search filters `from_date` / `to_date`: `YYYY-MM-DD`.
 * Verified against the live API (2026-12-16): the same range sent as DD-MM-YYYY matched no
 * documents, while YYYY-MM-DD returned the expected ones.
 */
export const SEARCH_DATE_FORMAT = 'yyyy-MM-dd'

export function formatSearchDate(date: Date): string {
  return format(date, SEARCH_DATE_FORMAT)
}

/** Date format kept in the page URL (sortable and unambiguous, unlike the API's DD-MM-YYYY). */
const URL_DATE_FORMAT = 'yyyy-MM-dd'

export function toUrlDate(date: Date): string {
  return format(date, URL_DATE_FORMAT)
}

/** Strictly parses a URL date; anything that is not a real calendar day gives `undefined`. */
export function fromUrlDate(value: string | null | undefined): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined
  const parsed = parse(value, URL_DATE_FORMAT, new Date(0))
  // Round-trip rejects overflow such as 2024-02-31, which date-fns would otherwise shift.
  return isValid(parsed) && format(parsed, URL_DATE_FORMAT) === value ? parsed : undefined
}

/**
 * Display text for a document date taken from a response.
 * The response date format is unverified (assumption A-5), so only the two
 * obvious layouts are reformatted; anything else is shown exactly as received.
 */
export function formatDocumentDate(raw: string): string {
  const parsed = parseDocumentDate(raw)
  return parsed ? format(parsed, 'dd MMM yyyy') : raw.trim()
}

/** The real calendar date of a response date, or `undefined` when it is in neither recognised layout. */
export function parseDocumentDate(raw: string): Date | undefined {
  const text = raw.trim()
  let parsed: Date | undefined
  if (/^\d{2}-\d{2}-\d{4}$/.test(text)) parsed = parse(text, API_DATE_FORMAT, new Date(0))
  else if (/^\d{4}-\d{2}-\d{2}([T ]|$)/.test(text)) parsed = parseISO(text)
  return parsed && isValid(parsed) ? parsed : undefined
}
