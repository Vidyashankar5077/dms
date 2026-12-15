import { Database } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { ADMIN_NAV, MAIN_NAV, type NavItem } from '@/constants/navigation'
import { cn } from '@/lib/utils'
import { Brand } from './Brand'

function NavGroup({
  heading,
  items,
  onNavigate,
}: {
  heading?: string
  items: readonly NavItem[]
  onNavigate?: () => void
}) {
  return (
    <div className="space-y-1">
      {heading ? (
        <div className="flex items-center gap-3 px-3 pb-1">
          <p className="text-[11px] font-medium text-sidebar-foreground/60">{heading}</p>
          <span aria-hidden="true" className="h-px flex-1 bg-sidebar-border" />
        </div>
      ) : null}
      <ul className="space-y-1">
        {items.map(({ label, to, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-sidebar-ring/60',
                  isActive
                    ? 'bg-linear-to-r from-sidebar-primary to-[oklch(0.45_0.21_268)] text-sidebar-primary-foreground shadow-md shadow-black/20'
                    : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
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

/**
 * The storage figure is intentionally NOT drawn from sample numbers: the API
 * exposes no storage endpoint, so this card says so instead of showing a bar.
 */
function StorageNotice() {
  return (
    <div className="rounded-lg bg-sidebar-accent/70 p-3 ring-1 ring-sidebar-border" data-testid="storage-usage">
      <div className="flex items-center gap-2 text-[13px] font-medium text-sidebar-foreground">
        <Database className="size-3.5 text-sidebar-ring" aria-hidden="true" />
        Storage usage
      </div>
      <p className="mt-1 text-[11px] leading-snug text-sidebar-foreground/60">Not reported by the document service.</p>
      <div aria-hidden="true" className="mt-2.5 h-1.5 rounded-full border border-dashed border-sidebar-foreground/25" />
    </div>
  )
}

/** Navigation content of the mobile drawer (desktop uses HeaderNav). */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col text-sidebar-foreground">
      <div className="shrink-0 px-5 pt-5 pb-4">
        <Brand />
      </div>
      <nav aria-label="Mobile primary" className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        <NavGroup items={MAIN_NAV} onNavigate={onNavigate} />
        <NavGroup heading="Administration" items={ADMIN_NAV} onNavigate={onNavigate} />
      </nav>
      <div className="shrink-0 p-3">
        <StorageNotice />
      </div>
    </div>
  )
}
