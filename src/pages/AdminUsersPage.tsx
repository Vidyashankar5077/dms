import { Info, Users } from 'lucide-react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader, UsersIllustration } from '@/components/common'
import { CreateUserCard, type CreateUserOutcome } from '@/components/admin/CreateUserCard'
import { UserFeatures } from '@/components/admin/UserFeatures'
import { UsersListCard } from '@/components/admin/UsersListCard'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { CreateUserFormValues, PreviewUser } from '@/schemas/admin'

export default function AdminUsersPage() {
  // Held in memory only: there is no endpoint to create, list or delete users, so nothing is sent or kept.
  const [users, setUsers] = useState<PreviewUser[]>([])

  const create = useCallback(
    (values: CreateUserFormValues): CreateUserOutcome => {
      const username = values.username // already trimmed by the schema
      if (users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
        return { ok: false, field: 'username', message: 'This username is already in the preview list' }
      }
      // The password is validated by the form and goes no further: it is not kept anywhere.
      setUsers((current) => [{ id: crypto.randomUUID(), username, createdAt: new Date() }, ...current])
      toast.info('Added to the preview list only', {
        description: 'Nothing was sent to a server or saved, and this user cannot sign in.',
      })
      return { ok: true }
    },
    [users],
  )

  const remove = useCallback((id: string) => setUsers((current) => current.filter((user) => user.id !== id)), [])

  return (
    <div className="space-y-5">
      <PageHeader
        icon={Users}
        title="User Management"
        description="Create and manage application users for the Document Management System."
        illustration={<UsersIllustration className="-my-2 h-24 w-auto lg:h-28" />}
      />

      <Alert className="border-indigo-200 bg-indigo-50/70 text-indigo-950">
        <Info className="size-5 text-indigo-600" aria-hidden="true" />
        <AlertTitle className="font-semibold text-indigo-700">Frontend demonstration only</AlertTitle>
        <AlertDescription className="text-indigo-950/80">
          The supplied API has no user-creation or user-listing endpoint. This form validates input and shows the
          intended interface, but nothing is sent to a server, saved, or used to sign in.
        </AlertDescription>
      </Alert>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <CreateUserCard onCreate={create} />
        <UsersListCard users={users} onRemove={remove} />
      </div>

      <UserFeatures />
    </div>
  )
}
