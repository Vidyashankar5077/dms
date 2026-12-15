import { useMutation } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { validateOtp } from '@/services/authService'

interface VerifyOtpVariables {
  mobileNumber: string
  otp: string
}

/**
 * Validates the OTP (POST /validateOTP). On success the session is stored,
 * which makes the route guards let the user in.
 */
export function useVerifyOtp() {
  const { signIn } = useAuth()
  return useMutation({
    mutationFn: ({ mobileNumber, otp }: VerifyOtpVariables) => validateOtp(mobileNumber, otp),
    onSuccess: (session) => signIn(session),
  })
}
