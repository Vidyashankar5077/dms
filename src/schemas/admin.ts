import { z } from 'zod'

/**
 * Password guidance shown next to the field AND enforced by `createUserSchema`, from one list so
 * what the checklist says and what the form accepts cannot drift apart.
 * `required: false` rules are advice only: they never block the form.
 */
export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', required: true, test: (value: string) => value.length >= 8 },
  { id: 'number', label: 'Includes a number', required: true, test: (value: string) => /\d/.test(value) },
  {
    id: 'upper',
    label: 'Includes an uppercase letter (recommended)',
    required: false,
    test: (value: string) => /[A-Z]/.test(value),
  },
] as const

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(32, 'Username must be at most 32 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Use letters, numbers, dot, underscore or hyphen only'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(64, 'Password must be at most 64 characters')
    .regex(/\d/, 'Password must include a number'),
})

export type CreateUserFormValues = z.infer<typeof createUserSchema>

/**
 * A user added through the demonstration form. It exists only in this page's memory (never sent,
 * never stored, never usable to sign in) and deliberately has NO password field: the password is
 * validated and then discarded.
 */
export interface PreviewUser {
  id: string
  username: string
  createdAt: Date
}
