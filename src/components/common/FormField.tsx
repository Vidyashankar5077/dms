import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface FormFieldProps {
  /** Must match the `id` of the control rendered as `children`. */
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  className?: string
  /** Optional extra classes for the label (e.g. larger type on marketing-style screens). */
  labelClassName?: string
  children: ReactNode
}

/**
 * Label + control + hint/error wrapper. The control should set
 * `aria-invalid` and `aria-describedby={`${id}-message`}` when it renders
 * an error or hint.
 */
export function FormField({ id, label, error, hint, required, className, labelClassName, children }: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className={labelClassName}>
        {label}
        {required ? (
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        ) : null}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-message`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-message`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
