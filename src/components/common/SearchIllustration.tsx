import { useId } from 'react'

/** Decorative documents-and-magnifier illustration for the search banner. Pure SVG, no image asset. */
export function SearchIllustration({ className }: { className?: string }) {
  const id = useId()
  const g = (name: string) => `${id}-${name}`
  return (
    <svg viewBox="0 0 360 200" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g('sheet')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e8ecff" />
        </linearGradient>
        <linearGradient id={g('back')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d5ae6" />
          <stop offset="1" stopColor="#4a35c9" />
        </linearGradient>
        <linearGradient id={g('lens')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#dfe6ff" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <ellipse cx="190" cy="194" rx="150" ry="8" fill="#4f46e5" opacity="0.12" />
      {/* purple folder-back sheet */}
      <g transform="rotate(-8 70 120)">
        <rect x="40" y="52" width="92" height="124" rx="10" fill={`url(#${g('back')})`} />
      </g>
      {/* pale sheets */}
      <g transform="rotate(-5 118 110)">
        <rect x="82" y="42" width="88" height="124" rx="8" fill={`url(#${g('sheet')})`} stroke="#d5dcff" />
        <rect x="96" y="60" width="44" height="5" rx="2.5" fill="#b6c2f5" />
        <rect x="96" y="72" width="58" height="5" rx="2.5" fill="#cbd4fa" />
      </g>
      <g>
        <rect x="140" y="22" width="104" height="146" rx="9" fill={`url(#${g('sheet')})`} stroke="#d5dcff" />
        <rect x="156" y="42" width="56" height="6" rx="3" fill="#b6c2f5" />
        <rect x="156" y="56" width="72" height="5" rx="2.5" fill="#cbd4fa" />
        <rect x="156" y="68" width="50" height="5" rx="2.5" fill="#cbd4fa" />
        <rect x="156" y="80" width="64" height="5" rx="2.5" fill="#cbd4fa" />
      </g>
      {/* PDF badge */}
      <g transform="rotate(8 262 40)">
        <rect x="236" y="22" width="52" height="30" rx="7" fill="#ef4452" />
        <text x="262" y="42" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" fontFamily="Inter, sans-serif">
          PDF
        </text>
      </g>
      {/* image card */}
      <g transform="rotate(6 300 120)">
        <rect x="262" y="84" width="74" height="66" rx="9" fill={`url(#${g('sheet')})`} stroke="#d5dcff" />
        <path d="M268 142 292 112l14 15 10-9 16 24Z" fill="#6d5ae6" opacity="0.9" />
        <circle cx="318" cy="102" r="6" fill="#4f6bf0" />
      </g>
      {/* magnifier */}
      <g>
        <circle cx="196" cy="108" r="34" fill={`url(#${g('lens')})`} stroke="#4338ca" strokeWidth="9" />
        <path d="M222 134 252 164" stroke="#4338ca" strokeWidth="11" strokeLinecap="round" />
        <path d="M178 100a20 20 0 0 1 16-14" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.9" />
      </g>
    </svg>
  )
}
