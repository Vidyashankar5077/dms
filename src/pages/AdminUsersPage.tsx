import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, FlaskConical, ShieldCheck, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { EmptyState, FormField, IconTitle, PageHeader } from '@/components/common'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { CARD_HEADER_DIVIDED, PRIMARY_GRADIENT } from '@/lib/styles'
import { createUserSchema, type CreateUserFormValues } from '@/schemas/admin'

export default function AdminUsersPage() {
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { username: '', password: '' },
  })

  function onValid() {
    toast.info('Demo only: user not created', {
      description: 'The form is valid, but the backend has no user-creation endpoint, so nothing was saved.',
    })
    reset()
  }

  return (
    <>
      <PageHeader
        icon={ShieldCheck}
        title="User Management"
        description="Create application users (static administration form)."
      />
      <Alert className="mb-5 border-warning/50 bg-warning/10">
        <FlaskConical aria-hidden="true" />
        <AlertTitle>Frontend demonstration only</AlertTitle>
        <AlertDescription>
          The supplied API has no user-creation or user-listing endpoint. This form validates input and
          shows the intended interface, but nothing is sent to a server, saved, or used to sign in.
        </AlertDescription>
      </Alert>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader className={CARD_HEADER_DIVIDED}>
            <CardTitle>
              <IconTitle icon={UserPlus}>Create user</IconTitle>
            </CardTitle>
            <CardDescription>Enter a username and a password.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onValid)} noValidate className="space-y-4">
              <FormField id="username" label="Username" required error={errors.username?.message}>
                <Input
                  id="username"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.username)}
                  aria-describedby="username-message"
                  {...register('username')}
                />
              </FormField>
              <FormField id="password" label="Password" required error={errors.password?.message}>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="pr-10"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby="password-message"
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
              <Button type="submit" className={`w-full ${PRIMARY_GRADIENT}`}>
                <UserPlus aria-hidden="true" />
                Create user
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className={CARD_HEADER_DIVIDED}>
            <CardTitle>
              <IconTitle icon={Users}>Users</IconTitle>
            </CardTitle>
            <CardDescription>Existing application users.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Users}
              title="No users to list"
              description="There is no endpoint to list users, so this table stays empty."
            />
          </CardContent>
        </Card>
      </div>
    </>
  )
}
