import { LogOut, UserRound } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/hooks/useAuth'
import { maskMobileNumber } from '@/utils/format'

export function UserMenu() {
  const { session, signOut } = useAuth()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const masked = session ? maskMobileNumber(session.mobileNumber) : ''

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-10 gap-2 px-1.5 sm:px-2" aria-label="Open user menu">
            <Avatar size="sm">
              <AvatarFallback>
                <UserRound className="size-4" aria-hidden="true" />
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-medium">{masked}</span>
              <span className="block text-xs text-muted-foreground">Signed in</span>
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <span className="block text-xs text-muted-foreground">Signed in as</span>
            <span className="block text-sm font-medium">{masked}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setConfirmOpen(true)}>
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Sign out?"
        description="You will need a new one-time password to sign in again."
        confirmLabel="Sign out"
        onConfirm={() => {
          signOut()
          toast.success('You have been signed out')
        }}
      />
    </>
  )
}
