/**
 * Document categories.
 *
 * The backend exposes NO master-data endpoint for `minor_head`, so these lists
 * are static client-side data (the assignment PDF §3.1.3 gives these as
 * examples). If the accepted server-side set differs, this is the only file
 * to change. See API_INTEGRATION_DOCUMENTATION.md (assumptions A-6, A-7).
 */
export const MAJOR_HEADS = ['Personal', 'Professional'] as const
export type MajorHead = (typeof MAJOR_HEADS)[number]

export const MINOR_HEADS: Record<MajorHead, readonly string[]> = {
  Personal: ['John', 'Tom', 'Emily', 'Sophia', 'Michael'],
  Professional: ['Accounts', 'HR', 'IT', 'Finance', 'Legal', 'Operations'],
}

export const MINOR_HEAD_LABEL: Record<MajorHead, string> = {
  Personal: 'Name',
  Professional: 'Department',
}
