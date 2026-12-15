import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Card heading with a small tinted icon tile, used inside `CardTitle`. */
export function IconTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      {children}
    </span>
  )
}
