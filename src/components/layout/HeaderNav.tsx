import { NavLink } from 'react-router-dom'
import { ADMIN_NAV, MAIN_NAV } from '@/constants/navigation'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [...MAIN_NAV, ...ADMIN_NAV]

/** Every sidebar destination (main + administration) as a horizontal header menu, lg and up. */
export function HeaderNav() {
  return (
    <nav aria-label="Primary" className="hidden min-w-0 flex-1 lg:block">
      <ul className="flex items-center gap-1">
        {NAV_ITEMS.map(({ label, to, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive
                    ? 'bg-primary/10 text-primary'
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
    </nav>
  )
}
