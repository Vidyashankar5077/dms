import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, FolderOpen, Info, KeyRound, Send, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { LoginStepper, type LoginStep } from '@/components/auth/LoginStepper'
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

type Step = LoginStep

/** Client-side cooldown before "Resend OTP" is offered again (UX only). */
const RESEND_COOLDOWN_SECONDS = 30

const LABEL_CLASS = 'text-base font-semibold'
const INPUT_CLASS = 'h-12 rounded-xl bg-white pl-11 text-base shadow-xs'
const PRIMARY_BUTTON_CLASS =
  'h-12 w-full rounded-xl bg-linear-to-r from-[#3f51e0] to-[#6a4fe0] text-base font-semibold text-white shadow-lg shadow-indigo-500/25 hover:brightness-110'
const SECONDARY_BUTTON_CLASS = 'h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground'

/** Input with a leading icon. The icon is decorative; the label names the control. */
function IconInput({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="relative">
      <Icon
        className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      {children}
    </div>
  )
}

function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-primary/[0.07] px-4 py-3.5 text-sm leading-relaxed text-primary">
      <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}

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
    // Validate as the user types/pastes so a bad paste is flagged immediately.
    mode: 'onChange',
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {error ? <ApiErrorAlert error={error} title="Could not send OTP" /> : null}
      <FormField
        id="mobileNumber"
        label="Mobile Number"
        labelClassName={LABEL_CLASS}
        required
        error={errors.mobileNumber?.message}
      >
        <IconInput icon={Smartphone}>
          <Input
            id="mobileNumber"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            autoFocus
            placeholder="Enter your mobile number"
            disabled={isPending}
            aria-invalid={Boolean(errors.mobileNumber)}
            aria-describedby="mobileNumber-message"
            className={INPUT_CLASS}
            {...register('mobileNumber')}
          />
        </IconInput>
      </FormField>
      <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={isPending}>
        {isPending ? <Spinner /> : <Send aria-hidden="true" />}
        {isPending ? 'Sending OTP…' : 'Send OTP'}
      </Button>
      <InfoNote>We&apos;ll send a one-time password (OTP) to your registered mobile number.</InfoNote>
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
    mode: 'onChange',
  })

  // A rejected OTP is an expected, field-level problem; anything else is a
  // system problem and gets the full alert.
  const otpRejected = isApiError(verifyError) && verifyError.kind === 'business'
  const busy = isVerifying || isResending

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      {verifyError && !otpRejected ? <ApiErrorAlert error={verifyError} title="Could not sign you in" /> : null}
      {resendError ? <ApiErrorAlert error={resendError} title="Could not resend OTP" /> : null}
      <FormField
        id="otp"
        label="One-Time Password"
        labelClassName={LABEL_CLASS}
        required
        error={errors.otp?.message ?? (otpRejected ? verifyError.message : undefined)}
      >
        <IconInput icon={KeyRound}>
          <Input
            id="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            placeholder="Enter OTP"
            disabled={busy}
            aria-invalid={Boolean(errors.otp) || otpRejected}
            aria-describedby="otp-message"
            className={INPUT_CLASS}
            {...register('otp')}
          />
        </IconInput>
      </FormField>
      <Button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={busy}>
        {isVerifying ? <Spinner /> : <ShieldCheck aria-hidden="true" />}
        {isVerifying ? 'Verifying…' : 'Verify and sign in'}
      </Button>
      <InfoNote>
        OTP requested for <span className="font-semibold">{maskMobileNumber(mobileNumber)}</span>. Enter it above to
        continue.
      </InfoNote>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" className={SECONDARY_BUTTON_CLASS} onClick={onBack} disabled={busy}>
          <ArrowLeft aria-hidden="true" />
          Change number
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={SECONDARY_BUTTON_CLASS}
          onClick={onResend}
          disabled={busy || resendSeconds > 0}
        >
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
    <Card className="gap-7 rounded-3xl bg-white shadow-[0_24px_70px_-20px_rgba(45,55,150,0.35)] ring-1 ring-white [--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(10)]">
      <CardHeader className="justify-items-center gap-2 text-center">
        <span className="mb-2 flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-sm ring-1 ring-primary/10">
          <FolderOpen className="size-7" aria-hidden="true" />
        </span>
        <CardTitle>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[1.65rem]">Document Management System</h1>
        </CardTitle>
        <CardDescription className="text-base">
          {step === 'mobile' ? 'Sign in to your account using OTP' : 'Enter the one-time password to continue'}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-7">
        <LoginStepper current={step} />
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
