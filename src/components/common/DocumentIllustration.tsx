import { useId } from 'react'

/** Decorative document/cloud illustration. Pure SVG, no image asset. */
export function DocumentIllustration({ className }: { className?: string }) {
  const id = useId()
  const g = (name: string) => `${id}-${name}`
  return (
    <svg viewBox="0 0 360 200" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g('folder')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f6bf0" />
          <stop offset="1" stopColor="#2a3fd1" />
        </linearGradient>
        <linearGradient id={g('cloud')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d8bff" />
          <stop offset="1" stopColor="#4a5ff0" />
        </linearGradient>
        <linearGradient id={g('sheet')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e8ecff" />
        </linearGradient>
      </defs>
      {/* soft glow */}
      <ellipse cx="190" cy="196" rx="150" ry="10" fill="#4f6bf0" opacity="0.12" />
      {/* back sheets */}
      <g transform="rotate(-6 120 100)">
        <rect x="92" y="38" width="86" height="112" rx="8" fill={`url(#${g('sheet')})`} stroke="#d5dcff" />
        <rect x="104" y="56" width="46" height="5" rx="2.5" fill="#b6c2f5" />
        <rect x="104" y="68" width="58" height="5" rx="2.5" fill="#cbd4fa" />
        <rect x="104" y="80" width="40" height="5" rx="2.5" fill="#cbd4fa" />
      </g>
      <g>
        <rect x="150" y="24" width="92" height="124" rx="8" fill={`url(#${g('sheet')})`} stroke="#d5dcff" />
        <rect x="164" y="42" width="52" height="5" rx="2.5" fill="#b6c2f5" />
        <rect x="164" y="54" width="64" height="5" rx="2.5" fill="#cbd4fa" />
        <rect x="164" y="66" width="44" height="5" rx="2.5" fill="#cbd4fa" />
        <rect x="204" y="86" width="40" height="20" rx="4" fill="#e5484d" />
        <text x="224" y="100" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" fontFamily="Inter, sans-serif">
          PDF
        </text>
      </g>
      {/* image card */}
      <g>
        <rect x="248" y="86" width="76" height="62" rx="8" fill={`url(#${g('sheet')})`} stroke="#d5dcff" />
        <path d="M252 140 276 114l14 14 10-8 20 20Z" fill="#4f6bf0" opacity="0.9" />
        <circle cx="306" cy="102" r="6" fill="#4f6bf0" />
      </g>
      {/* folder */}
      <path d="M70 110a8 8 0 0 1 8-8h40l10 12h106a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H78a8 8 0 0 1-8-8Z" fill={`url(#${g('folder')})`} />
      <path d="M70 136h132v34a8 8 0 0 1-8 8H78a8 8 0 0 1-8-8Z" fill="#1f33b8" opacity="0.35" />
      {/* cloud with arrow */}
      <g>
        <path
          d="M258 68a20 20 0 0 1 4-39 26 26 0 0 1 49 6 18 18 0 0 1-2 33Z"
          fill={`url(#${g('cloud')})`}
        />
        <path d="M286 62V40m0 0-8 8m8-8 8 8" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>
    </svg>
  )
}
