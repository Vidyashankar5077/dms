import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { EmptyState, FormField, PageHeader, PreviewNotice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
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
    toast.info('Form is valid', {
      description: 'The backend has no user-creation endpoint, so nothing was saved.',
    })
    reset()
  }

  return (
    <>
      <PageHeader
        title="User Management"
        description="Create application users (static administration form)."
      />
      <PreviewNotice phase="Phase 2">
        This is a static form. The supplied API has no user-creation endpoint, so submitted users are
        not saved.
      </PreviewNotice>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Create user</CardTitle>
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
              <Button type="submit" className="w-full">
                <UserPlus aria-hidden="true" />
                Create user
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Users</CardTitle>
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
