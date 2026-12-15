import { z } from 'zod'

/**
 * Format rules are intentionally loose: the backend's mobile-number and OTP
 * formats are undocumented. Tighten after real responses are captured.
 */
export const mobileNumberSchema = z.object({
  mobileNumber: z
    .string()
    .trim()
    .min(1, 'Enter your mobile number')
    .regex(/^\d{7,15}$/, 'Enter digits only (7 to 15 digits)'),
})

export const otpSchema = z.object({
  otp: z
    .string()
    .trim()
    .min(1, 'Enter the OTP')
    .regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits'),
})

export type MobileNumberFormValues = z.infer<typeof mobileNumberSchema>
export type OtpFormValues = z.infer<typeof otpSchema>
