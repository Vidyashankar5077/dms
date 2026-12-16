import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Header } from './Header'
import { MobileNav } from './MobileNav'
import { SessionRejectedBanner } from './SessionRejectedBanner'

/** Authenticated application shell: top header with navigation (drawer below lg) and a full-width main area. */
export function AppLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  return (
    <div className="min-h-svh bg-background">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>

      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />

      <div className="flex min-h-svh flex-col">
        <Header onOpenNav={() => setMobileNavOpen(true)} />
        <main id="main-content" className="w-full flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <SessionRejectedBanner />
          <Outlet />
        </main>
      </div>
    </div>
  )
}
