import { z } from 'zod'

/** What we persist after a successful login. */
export const sessionSchema = z.object({
  token: z.string().min(1),
  mobileNumber: z.string().min(1),
})

export type AuthSession = z.infer<typeof sessionSchema>
