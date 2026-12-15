import { format, isValid, parse, parseISO } from 'date-fns'

/**
 * Date format used by the API: `DD-MM-YYYY`.
 * ASSUMPTION A-5: inferred from the single Postman example ("12-02-2024");
 * not stated as a rule. Isolated here so it can be changed in one place.
 */
export const API_DATE_FORMAT = 'dd-MM-yyyy'

export function formatApiDate(date: Date): string {
  return format(date, API_DATE_FORMAT)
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
