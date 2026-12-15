import { z } from 'zod'

/** Request bodies, exactly as in the Postman collection. */
export const generateOtpRequestSchema = z.object({
  mobile_number: z.string().trim().min(1),
})

export const validateOtpRequestSchema = z.object({
  mobile_number: z.string().trim().min(1),
  otp: z.string().trim().min(1),
})

export type GenerateOtpRequest = z.infer<typeof generateOtpRequestSchema>
export type ValidateOtpRequest = z.infer<typeof validateOtpRequestSchema>
