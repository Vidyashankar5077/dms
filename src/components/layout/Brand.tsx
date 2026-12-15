import { Link } from 'react-router-dom'
import { AllsoftLogo } from '@/components/auth/AllsoftLogo'
import { ROUTES } from '@/constants/routes'

/** Allsoft wordmark with the product name; designed for the dark navy sidebar. */
export function Brand() {
  return (
    <Link
      to={ROUTES.dashboard}
      aria-label="Allsoft Document Manager, go to dashboard"
      className="block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/60"
    >
      <AllsoftLogo />
      <span className="mt-2.5 block leading-tight">
        <span className="block text-sm font-semibold tracking-tight text-sidebar-foreground">
          Document Manager
        </span>
        <span className="block text-[11px] text-sidebar-foreground/60">DMS Console</span>
      </span>
    </Link>
  )
}
