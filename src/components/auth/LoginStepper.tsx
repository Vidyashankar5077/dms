import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export type LoginStep = 'mobile' | 'otp'

const STEPS: ReadonlyArray<{ id: LoginStep; label: string }> = [
  { id: 'mobile', label: 'Enter Mobile' },
  { id: 'otp', label: 'Verify OTP' },
]

interface LoginStepperProps {
  current: LoginStep
  className?: string
}

/** Two-step progress indicator for the OTP sign-in flow. Presentational only. */
export function LoginStepper({ current, className }: LoginStepperProps) {
  const currentIndex = STEPS.findIndex((step) => step.id === current)

  return (
    <ol aria-label="Sign-in progress" className={cn('flex items-center justify-center gap-3', className)}>
      {STEPS.map((step, index) => {
        const isCurrent = index === currentIndex
        const isDone = index < currentIndex

        return (
          <li key={step.id} className="flex items-center gap-3" aria-current={isCurrent ? 'step' : undefined}>
            {index > 0 ? (
              <span
                aria-hidden="true"
                className={cn('h-px w-10 sm:w-14', index <= currentIndex ? 'bg-primary/60' : 'bg-border')}
              />
            ) : null}
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  'flex size-8 items-center justify-center rounded-full text-sm font-semibold transition-colors',
                  isCurrent || isDone
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {isDone ? <Check className="size-4" aria-hidden="true" /> : index + 1}
              </span>
              <span
                className={cn(
                  'text-sm whitespace-nowrap',
                  isCurrent ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                {step.label}
                {isDone ? <span className="sr-only"> (completed)</span> : null}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
