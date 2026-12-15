import { useMutation } from '@tanstack/react-query'
import { generateOtp } from '@/services/authService'

/** Requests an OTP for a mobile number (POST /generateOTP). */
export function useSendOtp() {
  return useMutation({
    mutationFn: (mobileNumber: string) => generateOtp(mobileNumber),
  })
}
