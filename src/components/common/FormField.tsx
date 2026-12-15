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
  /** Small element after the label, such as an info tooltip. Kept outside the <label> so it does not rename the control. */
  labelAddon?: ReactNode
  children: ReactNode
}

/**
 * Label + control + hint/error wrapper. The control should set
 * `aria-invalid` and `aria-describedby={`${id}-message`}` when it renders
 * an error or hint.
 */
export function FormField({
  id,
  label,
  error,
  hint,
  required,
  className,
  labelClassName,
  labelAddon,
  children,
}: FormFieldProps) {
  const labelElement = (
    <Label htmlFor={id} className={cn('gap-1', labelClassName)}>
      {label}
      {required ? (
        <span className="text-destructive" aria-hidden="true">
          *
        </span>
      ) : null}
    </Label>
  )
  return (
    <div className={cn('space-y-1.5', className)}>
      {labelAddon ? (
        <div className="flex items-center gap-1.5">
          {labelElement}
          {labelAddon}
        </div>
      ) : (
        labelElement
      )}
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
