import { Menu } from 'lucide-react'
import { useMatches } from 'react-router-dom'
import { OfflineIndicator } from '@/components/common/OfflineIndicator'
import { Button } from '@/components/ui/button'
import type { RouteHandle } from '@/routes/types'
import { UserMenu } from './UserMenu'

export function Header({ onOpenNav }: { onOpenNav: () => void }) {
  const matches = useMatches()
  const title = [...matches]
    .reverse()
    .map((m) => (m.handle as RouteHandle | undefined)?.title)
    .find(Boolean)

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80 sm:px-6 lg:px-8">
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
        <p className="truncate text-sm font-medium text-foreground">{title ?? 'Document Manager'}</p>
      </div>
      <OfflineIndicator />
      <UserMenu />
    </header>
  )
}
