import { z } from 'zod'

/** What we persist after a successful login. */
export const sessionSchema = z.object({
  token: z.string().min(1),
  mobileNumber: z.string().min(1),
  /** The server's `user_id` from validateOTP. Optional: sessions saved before this field existed lack it. */
  userId: z.string().min(1).optional(),
  /** The server's `user_name`, for display. Optional for the same reason. */
  userName: z.string().min(1).optional(),
})

export type AuthSession = z.infer<typeof sessionSchema>
