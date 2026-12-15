import { z } from 'zod'

/**
 * Format rules are intentionally loose: the backend's mobile-number and OTP
 * formats are undocumented. Tighten after real responses are captured.
 *
 * Anything that is not purely a phone number (letters, symbols, a pasted
 * sentence, spaces inside the value) gets the same "Enter your phone number"
 * message as an empty field, so the user always sees one clear instruction.
 */
export const MOBILE_REQUIRED_MESSAGE = 'Enter your phone number'

export const mobileNumberSchema = z.object({
  mobileNumber: z
    .string()
    .trim()
    .min(1, MOBILE_REQUIRED_MESSAGE)
    .regex(/^\d+$/, MOBILE_REQUIRED_MESSAGE)
    .regex(/^\d{7,15}$/, 'Phone number must be 7 to 15 digits'),
})

export const otpSchema = z.object({
  otp: z
    .string()
    .trim()
    .min(1, 'Enter the OTP')
    .regex(/^\d+$/, 'OTP must contain digits only')
    .regex(/^\d{4,8}$/, 'OTP must be 4 to 8 digits'),
})

export type MobileNumberFormValues = z.infer<typeof mobileNumberSchema>
export type OtpFormValues = z.infer<typeof otpSchema>
