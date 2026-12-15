import { env } from '@/config/env'

/**
 * Document categories.
 *
 * The backend exposes NO master-data endpoint for `minor_head`, so these lists
 * are static, client-side SAMPLE data (assignment PDF §3.1.3 gives these as
 * examples). They are configurable two ways:
 *   1. edit DEFAULT_MINOR_HEADS below, or
 *   2. set VITE_MINOR_HEADS_PERSONAL / VITE_MINOR_HEADS_PROFESSIONAL
 *      (comma-separated) at build time, no code change needed.
 * The server-side accepted set is unverified (assumptions A-6, A-7).
 */
export const MAJOR_HEADS = ['Personal', 'Professional'] as const
export type MajorHead = (typeof MAJOR_HEADS)[number]

const DEFAULT_MINOR_HEADS: Record<MajorHead, readonly string[]> = {
  Personal: ['John', 'Tom', 'Emily', 'Sophia', 'Michael'],
  Professional: ['Accounts', 'HR', 'IT', 'Finance', 'Legal', 'Operations'],
}

export const MINOR_HEADS: Record<MajorHead, readonly string[]> = {
  Personal: env.minorHeadOverrides.Personal ?? DEFAULT_MINOR_HEADS.Personal,
  Professional: env.minorHeadOverrides.Professional ?? DEFAULT_MINOR_HEADS.Professional,
}

export const MINOR_HEAD_LABEL: Record<MajorHead, string> = {
  Personal: 'Name',
  Professional: 'Department',
}
