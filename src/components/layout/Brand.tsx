import { FolderArchive } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '@/constants/routes'

export function Brand() {
  return (
    <Link
      to={ROUTES.dashboard}
      className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <FolderArchive className="size-5" aria-hidden="true" />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight">Document Manager</span>
        <span className="block text-xs text-muted-foreground">DMS Console</span>
      </span>
    </Link>
  )
}
