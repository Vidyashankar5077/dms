import { format } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface DatePickerFieldProps {
  value: Date | undefined
  onChange: (date: Date | undefined) => void
  id?: string
  placeholder?: string
  disabled?: boolean
  /** Earliest / latest selectable dates. */
  fromDate?: Date
  toDate?: Date
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

export function DatePickerField({
  value,
  onChange,
  id,
  placeholder = 'Pick a date',
  disabled,
  fromDate,
  toDate,
  ...aria
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn('w-full justify-start font-normal', !value && 'text-muted-foreground')}
          {...aria}
        >
          <CalendarIcon aria-hidden="true" />
          {value ? format(value, 'dd MMM yyyy') : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(date) => {
            onChange(date)
            setOpen(false)
          }}
          startMonth={fromDate}
          endMonth={toDate}
          captionLayout="dropdown"
          defaultMonth={value}
        />
      </PopoverContent>
    </Popover>
  )
}
