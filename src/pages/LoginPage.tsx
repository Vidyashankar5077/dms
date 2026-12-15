import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FormField } from '@/components/common'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  mobileNumberSchema,
  otpSchema,
  type MobileNumberFormValues,
  type OtpFormValues,
} from '@/schemas/auth'

type Step = 'mobile' | 'otp'

function MobileStep({ onSubmit }: { onSubmit: (values: MobileNumberFormValues) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<MobileNumberFormValues>({
    resolver: zodResolver(mobileNumberSchema),
    defaultValues: { mobileNumber: '' },
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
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
          placeholder="Enter mobile number"
          aria-invalid={Boolean(errors.mobileNumber)}
          aria-describedby="mobileNumber-message"
          {...register('mobileNumber')}
        />
      </FormField>
      <Button type="submit" className="w-full">
        <Smartphone aria-hidden="true" />
        Send OTP
      </Button>
    </form>
  )
}

function OtpStep({
  onSubmit,
  onBack,
}: {
  onSubmit: (values: OtpFormValues) => void
  onBack: () => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OtpFormValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  })

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <FormField id="otp" label="One-time password" required error={errors.otp?.message}>
        <Input
          id="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="Enter OTP"
          aria-invalid={Boolean(errors.otp)}
          aria-describedby="otp-message"
          {...register('otp')}
        />
      </FormField>
      <Button type="submit" className="w-full">
        Verify and sign in
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
        Use a different number
      </Button>
    </form>
  )
}

export default function LoginPage() {
  const [step, setStep] = useState<Step>('mobile')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Sign in</CardTitle>
        <CardDescription>
          {step === 'mobile'
            ? 'Enter your mobile number to receive a one-time password.'
            : 'Enter the one-time password sent to your mobile number.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <AlertTitle>Interface preview</AlertTitle>
          <AlertDescription>
            No OTP is requested or verified yet. Authentication is connected in Phase 2.
          </AlertDescription>
        </Alert>

        {step === 'mobile' ? (
          <MobileStep onSubmit={() => setStep('otp')} />
        ) : (
          <OtpStep
            onSubmit={() =>
              toast.info('OTP verification is not connected yet', {
                description: 'This arrives in Phase 2.',
              })
            }
            onBack={() => setStep('mobile')}
          />
        )}
      </CardContent>
    </Card>
  )
}
