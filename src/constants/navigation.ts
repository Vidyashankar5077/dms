import type { LucideIcon } from 'lucide-react'
import { LayoutDashboard, Search, ShieldCheck, Upload } from 'lucide-react'
import { ROUTES } from './routes'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
}

export const MAIN_NAV: readonly NavItem[] = [
  { label: 'Dashboard', to: ROUTES.dashboard, icon: LayoutDashboard, end: true },
  { label: 'Upload Document', to: ROUTES.upload, icon: Upload },
  { label: 'Search Documents', to: ROUTES.search, icon: Search },
]

export const ADMIN_NAV: readonly NavItem[] = [
  { label: 'User Management', to: ROUTES.adminUsers, icon: ShieldCheck },
]
