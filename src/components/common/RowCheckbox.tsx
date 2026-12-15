import { useEffect, useRef, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

interface RowCheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'onChange'> {
  checked: boolean
  /** Shows the "some selected" state; used by a select-all header box. */
  indeterminate?: boolean
  onCheckedChange: (checked: boolean) => void
  /** Accessible name, e.g. "Select row 3". */
  label: string
}

/** Native checkbox (free keyboard and screen-reader support) in the app's theme. */
export function RowCheckbox({
  checked,
  indeterminate = false,
  onCheckedChange,
  label,
  className,
  ...props
}: RowCheckboxProps) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // `indeterminate` is a DOM property with no HTML attribute.
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])

  return (
    <input
      {...props}
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onCheckedChange(event.target.checked)}
      className={cn(
        'size-4 shrink-0 cursor-pointer rounded border-input accent-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    />
  )
}
