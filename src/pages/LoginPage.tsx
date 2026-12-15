import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { ApiErrorAlert, FormField, Spinner } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useCountdown } from '@/hooks/useCountdown'
import { useSendOtp } from '@/hooks/useSendOtp'
import { useVerifyOtp } from '@/hooks/useVerifyOtp'
import {
  mobileNumberSchema,
  otpSchema,
  type MobileNumberFormValues,
  type OtpFormValues,
} from '@/schemas/auth'
import { isApiError } from '@/services/errors'
import { maskMobileNumber } from '@/utils/format'

type Step = 'mobile' | 'otp'

/** Client-side cooldown before "Resend OTP" is offered again (UX only). */
const RESEND_COOLDOWN_SECONDS = 30

interface MobileStepProps {
  defaultValue: string
  isPending: boolean
  error: unknown
  onSubmit: (values: MobileNumberFormValues) => void
}

function MobileStep({ defaultValue, isPending, error, onSubmit }: MobileStepProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<MobileNumberFormValues>({
    resolver: zodResolver(mobileNumberSchema),
    defaultValues: { mobileNumber: defaultValue },
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {error ? <ApiErrorAlert error={error} title="Could not send OTP" /> : null}
      <FormField
        id="mobileNumber"
        label="Mobile number"
        required
        error={errors.mobileNumber?.message}
        hint="Use the number registered for your account."
      >
        <Input
          id="mobileNumber"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          autoFocus
          placeholder="Enter mobile number"
          disabled={isPending}
          aria-invalid={Boolean(errors.mobileNumber)}
          aria-describedby="mobileNumber-message"
          {...register('mobileNumber')}
        />
      </FormField>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? <Spinner /> : <Smartphone aria-hidden="true" />}
        {isPending ? 'Sending OTP…' : 'Send OTP'}
      </Button>
    </form>
  )
}

interface OtpStepProps {
  mobileNumber: string
  isVerifying: boolean
  verifyError: unknown
  isResending: boolean
  resendError: unknown
  resendSeconds: number
  onSubmit: (values: OtpFormValues) => void
  onResend: () => void
  onBack: () => void
}

function OtpStep({
  mobileNumber,
  isVerifying,
  verifyError,
  isResending,
  resendError,
  resendSeconds,
  onSubmit,
  onResend,
  onBack,
}: OtpStepProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OtpFormValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  })

  // A rejected OTP is an expected, field-level problem; anything else is a
  // system problem and gets the full alert.
  const otpRejected = isApiError(verifyError) && verifyError.kind === 'business'
  const busy = isVerifying || isResending

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <p className="text-sm text-muted-foreground">
        OTP requested for <span className="font-medium text-foreground">{maskMobileNumber(mobileNumber)}</span>.
      </p>
      {verifyError && !otpRejected ? <ApiErrorAlert error={verifyError} title="Could not sign you in" /> : null}
      {resendError ? <ApiErrorAlert error={resendError} title="Could not resend OTP" /> : null}
      <FormField
        id="otp"
        label="One-time password"
        required
        error={errors.otp?.message ?? (otpRejected ? verifyError.message : undefined)}
      >
        <Input
          id="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          placeholder="Enter OTP"
          disabled={busy}
          aria-invalid={Boolean(errors.otp) || otpRejected}
          aria-describedby="otp-message"
          {...register('otp')}
        />
      </FormField>
      <Button type="submit" className="w-full" disabled={busy}>
        {isVerifying ? <Spinner /> : null}
        {isVerifying ? 'Verifying…' : 'Verify and sign in'}
      </Button>
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBack} disabled={busy}>
          <ArrowLeft aria-hidden="true" />
          Change number
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onResend} disabled={busy || resendSeconds > 0}>
          {isResending ? <Spinner /> : null}
          {resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : 'Resend OTP'}
        </Button>
      </div>
    </form>
  )
}

export default function LoginPage() {
  const [step, setStep] = useState<Step>('mobile')
  const [mobileNumber, setMobileNumber] = useState('')
  const sendOtp = useSendOtp()
  const verifyOtp = useVerifyOtp()
  const resendTimer = useCountdown(0)

  function requestOtp(number: string, isResend: boolean) {
    sendOtp.mutate(number, {
      onSuccess: (result) => {
        setMobileNumber(number)
        setStep('otp')
        verifyOtp.reset()
        resendTimer.start(RESEND_COOLDOWN_SECONDS)
        toast.success(isResend ? 'OTP requested again' : 'OTP requested', {
          description: result.message,
        })
      },
    })
  }

  function backToMobile() {
    sendOtp.reset()
    verifyOtp.reset()
    setStep('mobile')
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Sign in</CardTitle>
        <CardDescription>
          {step === 'mobile'
            ? 'Enter your registered mobile number to receive a one-time password.'
            : 'Enter the one-time password to continue.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step === 'mobile' ? (
          <MobileStep
            defaultValue={mobileNumber}
            isPending={sendOtp.isPending}
            error={sendOtp.error}
            onSubmit={({ mobileNumber: value }) => requestOtp(value, false)}
          />
        ) : (
          <OtpStep
            mobileNumber={mobileNumber}
            isVerifying={verifyOtp.isPending}
            verifyError={verifyOtp.error}
            isResending={sendOtp.isPending}
            resendError={sendOtp.error}
            resendSeconds={resendTimer.remaining}
            onSubmit={({ otp }) => verifyOtp.mutate({ mobileNumber, otp })}
            onResend={() => requestOtp(mobileNumber, true)}
            onBack={backToMobile}
          />
        )}
      </CardContent>
    </Card>
  )
}
