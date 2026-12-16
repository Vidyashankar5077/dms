import {
  adaptGenerateOtpResponse,
  adaptValidateOtpResponse,
  type GenerateOtpResult,
} from '@/adapters/authAdapters'
import { generateOtpRequestSchema, validateOtpRequestSchema } from '@/schemas/api/auth'
import type { AuthSession } from '@/schemas/session'
import { apiClient } from './apiClient'

/** POST /generateOTP: asks the backend to send an OTP to a registered number. */
export async function generateOtp(mobileNumber: string): Promise<GenerateOtpResult> {
  const body = generateOtpRequestSchema.parse({ mobile_number: mobileNumber })
  const response = await apiClient.post<unknown>('/generateOTP', body)
  return adaptGenerateOtpResponse(response.data)
}

/** POST /validateOTP: exchanges mobile number + OTP for a session token. */
export async function validateOtp(mobileNumber: string, otp: string): Promise<AuthSession> {
  const body = validateOtpRequestSchema.parse({ mobile_number: mobileNumber, otp })
  const response = await apiClient.post<unknown>('/validateOTP', body)
  const { token, userId, userName } = adaptValidateOtpResponse(response.data)
  return {
    token,
    mobileNumber: body.mobile_number,
    ...(userId !== undefined && { userId }),
    ...(userName !== undefined && { userName }),
  }
}
