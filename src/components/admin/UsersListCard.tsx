import { format } from 'date-fns'
import { Search, Trash2, Users, UserX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EmptyState } from '@/components/common'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { PreviewUser } from '@/schemas/admin'

interface UsersListCardProps {
  /** Users added through the demonstration form in this visit. There is no server list. */
  users: readonly PreviewUser[]
  onRemove: (id: string) => void
}

const CREATED_FORMAT = 'd MMM yyyy, hh:mm a'

/**
 * The users table. The API has no user-listing endpoint, so this never shows server records:
 * it holds only what was added through the form during this visit, each row marked "Preview only".
 */
export function UsersListCard({ users, onRemove }: UsersListCardProps) {
  const [term, setTerm] = useState('')
  const needle = term.trim().toLowerCase()
  const shown = useMemo(
    () => (needle ? users.filter((user) => user.username.toLowerCase().includes(needle)) : users),
    [users, needle],
  )

  return (
    <Card>
      {/* Same header look as SectionHeading, with the search box beside the title. */}
      <div className="-mt-(--card-spacing) flex flex-col gap-3 border-b bg-linear-to-r from-primary/[0.04] to-transparent px-(--card-spacing) py-(--card-spacing) sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
            <Users className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base leading-snug font-medium">Users</h2>
            <p className="text-[13px] text-muted-foreground">Existing application users.</p>
          </div>
        </div>
        <div className="relative sm:w-64 sm:shrink-0">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search users"
            placeholder="Search user..."
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            disabled={users.length === 0}
            title={users.length === 0 ? 'There are no users to search yet' : undefined}
            maxLength={64}
            className="h-10 pl-9"
          />
        </div>
      </div>

      <CardContent className="px-0">
        <Table aria-label="Users">
          <TableHeader>
            <TableRow className="bg-slate-50 hover:bg-slate-50">
              <TableHead className="hidden w-12 pl-5 sm:table-cell">#</TableHead>
              <TableHead className="pl-5 sm:pl-2">Username</TableHead>
              <TableHead className="hidden md:table-cell">Created On</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="pr-5 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          {shown.length > 0 ? (
            <TableBody>
              {shown.map((user, index) => (
                <TableRow key={user.id}>
                  <TableCell className="hidden pl-5 text-muted-foreground sm:table-cell">{index + 1}</TableCell>
                  {/* A long name wraps, so Status and Actions stay on a phone screen. */}
                  <TableCell className="pl-5 font-medium break-all whitespace-normal sm:pl-2">
                    {user.username}
                    {/* Narrow screens: the Created On column is hidden, so the date moves under the name. */}
                    <span className="block text-xs font-normal text-muted-foreground md:hidden">
                      {format(user.createdAt, CREATED_FORMAT)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap md:table-cell">
                    {format(user.createdAt, CREATED_FORMAT)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      className="bg-indigo-50 text-indigo-700"
                      title="Kept in this page only; nothing was saved or sent to a server"
                    >
                      Preview only
                    </Badge>
                  </TableCell>
                  <TableCell className="pr-5">
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700"
                        aria-label={`Remove ${user.username} from the preview`}
                        title="Remove from this preview"
                        onClick={() => onRemove(user.id)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          ) : null}
        </Table>

        {users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No users to list"
            description="The API has no endpoint to list users, so no real user can appear here. Users you add with the form show up here for this visit only, marked Preview only."
            className="py-12"
          />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={UserX}
            title={`No users match “${term.trim()}”`}
            description="Check the spelling or clear the search."
            action={
              <Button variant="outline" size="sm" onClick={() => setTerm('')}>
                Clear search
              </Button>
            }
            className="py-12"
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
