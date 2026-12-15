import { Menu } from 'lucide-react'
import { useMatches } from 'react-router-dom'
import { OfflineIndicator } from '@/components/common/OfflineIndicator'
import { Button } from '@/components/ui/button'
import type { RouteHandle } from '@/routes/types'
import { NotificationsMenu } from './NotificationsMenu'
import { UserMenu } from './UserMenu'

export function Header({ onOpenNav }: { onOpenNav: () => void }) {
  const matches = useMatches()
  const title = [...matches]
    .reverse()
    .map((m) => (m.handle as RouteHandle | undefined)?.title)
    .find(Boolean)

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 shadow-xs backdrop-blur supports-backdrop-filter:bg-background/80 sm:gap-3 sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenNav}
        aria-label="Open navigation menu"
      >
        <Menu aria-hidden="true" />
      </Button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold tracking-tight text-foreground">{title ?? 'Document Manager'}</p>
      </div>
      <OfflineIndicator />
      <NotificationsMenu />
      <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
      <UserMenu />
    </header>
  )
}
