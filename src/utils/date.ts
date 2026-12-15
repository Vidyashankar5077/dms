import { format } from 'date-fns'

/**
 * Date format used by the API: `DD-MM-YYYY`.
 * ASSUMPTION A-5: inferred from the single Postman example ("12-02-2024");
 * not stated as a rule. Isolated here so it can be changed in one place.
 */
export const API_DATE_FORMAT = 'dd-MM-yyyy'

export function formatApiDate(date: Date): string {
  return format(date, API_DATE_FORMAT)
}
