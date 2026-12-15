import type { LucideIcon } from 'lucide-react'
import { CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CARD_HEADER_DIVIDED } from '@/lib/styles'

interface SectionHeadingProps {
  icon: LucideIcon
  title: string
  description: string
  /** Id of the title, for `aria-labelledby` on the surrounding region. */
  titleId?: string
}

/** Card header with a tinted icon tile, title and one-line description. */
export function SectionHeading({ icon: Icon, title, description, titleId }: SectionHeadingProps) {
  return (
    <CardHeader className={`${CARD_HEADER_DIVIDED} bg-linear-to-r from-primary/[0.04] to-transparent`}>
      <div className="flex items-center gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <CardTitle id={titleId} className="text-base">
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </div>
    </CardHeader>
  )
}
