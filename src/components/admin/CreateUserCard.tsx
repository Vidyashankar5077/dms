import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Circle, Eye, EyeOff, Lock, User, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { FormField } from '@/components/common'
import { SectionHeading } from '@/components/upload/SectionHeading'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PRIMARY_GRADIENT } from '@/lib/styles'
import { cn } from '@/lib/utils'
import { PASSWORD_RULES, createUserSchema, type CreateUserFormValues } from '@/schemas/admin'

/** What the page says about a create attempt: accepted, or why a field is refused. */
export type CreateUserOutcome = { ok: true } | { ok: false; field: 'username'; message: string }

interface CreateUserCardProps {
  onCreate: (values: CreateUserFormValues) => CreateUserOutcome
}

export function CreateUserCard({ onCreate }: CreateUserCardProps) {
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { username: '', password: '' },
    // Say what is wrong once a field has been left, then keep it up to date while typing.
    mode: 'onTouched',
  })
  const password = useWatch({ control, name: 'password' }) ?? ''

  function submit(values: CreateUserFormValues) {
    const outcome = onCreate(values)
    if (outcome.ok) {
      reset()
      setShowPassword(false)
    } else {
      setError(outcome.field, { message: outcome.message })
    }
  }

  return (
    <Card>
      <SectionHeading icon={UserPlus} title="Create User" description="Add a new application user." />
      <CardContent>
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4" aria-label="Create user">
          <FormField id="username" label="Username" required error={errors.username?.message}>
            <div className="relative">
              <User
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="username"
                autoComplete="off"
                placeholder="Enter username"
                maxLength={64}
                className="h-10 pl-9"
                aria-invalid={Boolean(errors.username)}
                aria-describedby="username-message"
                {...register('username')}
              />
            </div>
          </FormField>

          <FormField id="password" label="Password" required error={errors.password?.message}>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Enter password"
                maxLength={128}
                className="h-10 pr-10 pl-9"
                aria-invalid={Boolean(errors.password)}
                aria-describedby="password-message password-rules"
                {...register('password')}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-1/2 right-1 -translate-y-1/2"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((s) => !s)}
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
          </FormField>

          <ul id="password-rules" aria-label="Password requirements" className="space-y-1.5 rounded-lg bg-muted/50 p-3">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(password)
              return (
                <li key={rule.id} data-met={met} className="flex items-center gap-2 text-[13px]">
                  {met ? (
                    <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                      <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                    </span>
                  ) : (
                    <Circle className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                  )}
                  <span className={cn(met ? 'text-foreground' : 'text-muted-foreground')}>{rule.label}</span>
                  <span className="sr-only">{met ? ': met' : ': not met'}</span>
                </li>
              )
            })}
          </ul>

          <Button type="submit" size="lg" className={cn('h-11 w-full text-sm', PRIMARY_GRADIENT)}>
            <UserPlus aria-hidden="true" />
            Create User
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
