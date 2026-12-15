import { NavLink } from 'react-router-dom'
import { ADMIN_NAV, MAIN_NAV, type NavItem } from '@/constants/navigation'
import { cn } from '@/lib/utils'
import { Brand } from './Brand'

function NavGroup({
  heading,
  items,
  onNavigate,
}: {
  heading: string
  items: readonly NavItem[]
  onNavigate?: () => void
}) {
  return (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
        {heading}
      </p>
      <ul className="space-y-0.5">
        {items.map(({ label, to, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Shared by the fixed desktop sidebar and the mobile drawer. */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b px-4">
        <Brand />
      </div>
      <nav aria-label="Primary" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <NavGroup heading="Documents" items={MAIN_NAV} onNavigate={onNavigate} />
        <NavGroup heading="Administration" items={ADMIN_NAV} onNavigate={onNavigate} />
      </nav>
      <div className="shrink-0 border-t px-4 py-3 text-xs text-muted-foreground">
        Document Management System
      </div>
    </div>
  )
}
