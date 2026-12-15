import { useId } from 'react'
import { cn } from '@/lib/utils'

interface AllsoftLogoProps {
  className?: string
}

/** Allsoft wordmark with a gradient peak mark. Pure SVG + text, no image asset. */
export function AllsoftLogo({ className }: AllsoftLogoProps) {
  const gradientId = useId()

  return (
    <span className={cn('inline-flex items-center gap-2 text-white', className)}>
      <svg viewBox="0 0 40 36" className="h-7 w-8" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="4" y1="34" x2="36" y2="2" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#38bdf8" />
            <stop offset="0.55" stopColor="#4f6bf0" />
            <stop offset="1" stopColor="#7c5cf0" />
          </linearGradient>
        </defs>
        <path d="M20 2 38 34H26.5L20 22.5 13.5 34H2L20 2Z" fill={`url(#${gradientId})`} />
        <path d="M20 14.5 26 25.5H14L20 14.5Z" fill="#0a1445" opacity="0.35" />
      </svg>
      <span className="text-2xl font-semibold tracking-tight">allsoft</span>
    </span>
  )
}
