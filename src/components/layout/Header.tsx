import { Menu } from 'lucide-react'
import { Link, useMatches } from 'react-router-dom'
import { AllsoftLogo } from '@/components/auth/AllsoftLogo'
import { OfflineIndicator } from '@/components/common/OfflineIndicator'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants/routes'
import type { RouteHandle } from '@/routes/types'
import { HeaderNav } from './HeaderNav'
import { NotificationsMenu } from './NotificationsMenu'
import { UserMenu } from './UserMenu'

/** Top bar: brand, all navigation pages (lg+), status and account controls. */
export function Header({ onOpenNav }: { onOpenNav: () => void }) {
  const matches = useMatches()
  const title = [...matches]
    .reverse()
    .map((m) => (m.handle as RouteHandle | undefined)?.title)
    .find(Boolean)

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-white px-4 shadow-xs sm:gap-3 sm:px-6 lg:gap-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={onOpenNav}
        aria-label="Open navigation menu"
      >
        <Menu aria-hidden="true" />
      </Button>

      <Link
        to={ROUTES.dashboard}
        aria-label="Allsoft Document Manager, go to dashboard"
        className="shrink-0 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {/* The smallest phones keep just the mark, so the page title is not cut off. */}
        <AllsoftLogo className="text-sidebar max-[399px]:[&>span]:sr-only" />
      </Link>

      <HeaderNav />

      {/* Below lg the menu lives in the drawer, so the current page name takes the nav's place. */}
      <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-foreground lg:hidden">
        {title ?? 'Document Manager'}
      </p>

      <OfflineIndicator />
      <NotificationsMenu />
      <span aria-hidden="true" className="hidden h-6 w-px bg-border sm:block" />
      <UserMenu />
    </header>
  )
}
