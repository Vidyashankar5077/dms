import { useId } from 'react'

/** Decorative profile-card illustration for the User Management banner. Pure SVG, no image asset. */
export function UsersIllustration({ className }: { className?: string }) {
  const id = useId()
  const g = (name: string) => `${id}-${name}`
  return (
    <svg viewBox="0 0 360 200" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g('card')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#eaeeff" />
        </linearGradient>
        <linearGradient id={g('avatar')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b6cf0" />
          <stop offset="1" stopColor="#3f2fc9" />
        </linearGradient>
        <linearGradient id={g('plus')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f5df0" />
          <stop offset="1" stopColor="#6a3fe0" />
        </linearGradient>
      </defs>
      <ellipse cx="190" cy="192" rx="150" ry="8" fill="#4f46e5" opacity="0.12" />
      {/* back card with list rows */}
      <rect x="200" y="46" width="130" height="104" rx="12" fill={`url(#${g('card')})`} stroke="#d5dcff" />
      <rect x="226" y="64" width="84" height="7" rx="3.5" fill="#cbd4fa" />
      <rect x="226" y="82" width="64" height="7" rx="3.5" fill="#dbe1fc" />
      <rect x="226" y="100" width="76" height="7" rx="3.5" fill="#dbe1fc" />
      <circle cx="214" cy="68" r="3.5" fill="#b6c2f5" />
      <circle cx="214" cy="86" r="3.5" fill="#cbd4fa" />
      <circle cx="214" cy="104" r="3.5" fill="#cbd4fa" />
      {/* left card with toggles */}
      <rect x="30" y="74" width="100" height="62" rx="11" fill={`url(#${g('card')})`} stroke="#d5dcff" />
      <circle cx="50" cy="94" r="6" fill="#b6c2f5" />
      <rect x="62" y="91" width="48" height="6" rx="3" fill="#cbd4fa" />
      <circle cx="50" cy="116" r="6" fill="#b6c2f5" />
      <rect x="62" y="113" width="36" height="6" rx="3" fill="#cbd4fa" />
      {/* front profile card */}
      <rect x="106" y="26" width="116" height="132" rx="14" fill={`url(#${g('card')})`} stroke="#d5dcff" />
      <circle cx="164" cy="64" r="20" fill={`url(#${g('avatar')})`} />
      <circle cx="164" cy="58" r="7" fill="#fff" />
      <path d="M150 76a14 14 0 0 1 28 0Z" fill="#fff" />
      <rect x="132" y="96" width="64" height="7" rx="3.5" fill="#cbd4fa" />
      <rect x="140" y="112" width="48" height="6" rx="3" fill="#dbe1fc" />
      <rect x="128" y="128" width="72" height="10" rx="5" fill="#e4e9ff" />
      {/* add badge */}
      <circle cx="226" cy="146" r="22" fill={`url(#${g('plus')})`} stroke="#fff" strokeWidth="4" />
      <path d="M226 136v20M216 146h20" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}
