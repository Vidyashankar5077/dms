import { useId } from 'react'

interface AuthIllustrationProps {
  className?: string
}

/**
 * Decorative document-management illustration: laptop showing a folder grid,
 * a floating cloud-upload tile, a PDF card and a foreground folder.
 * Pure SVG, no raster asset and no dependency. Hidden from assistive tech.
 */
export function AuthIllustration({ className }: AuthIllustrationProps) {
  const uid = useId()
  const id = (name: string) => `${uid}-${name}`
  const ref = (name: string) => `url(#${id(name)})`

  return (
    <svg viewBox="0 0 460 420" className={className} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id('glow')} cx="50%" cy="55%" r="50%">
          <stop offset="0" stopColor="#5b6cff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#5b6cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('screen')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f6ff" />
          <stop offset="1" stopColor="#dfe4fb" />
        </linearGradient>
        <linearGradient id={id('body')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b3f8f" />
          <stop offset="1" stopColor="#1d2260" />
        </linearGradient>
        <linearGradient id={id('folder')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8c7dff" />
          <stop offset="1" stopColor="#5a45e6" />
        </linearGradient>
        <linearGradient id={id('folderBack')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d5cf0" />
          <stop offset="1" stopColor="#4a3bd0" />
        </linearGradient>
        <linearGradient id={id('tile')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7d89ff" />
          <stop offset="1" stopColor="#4c58d8" />
        </linearGradient>
        <linearGradient id={id('mini')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fa2ff" />
          <stop offset="1" stopColor="#5b7de8" />
        </linearGradient>
        <filter id={id('shadow')} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#050a30" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Ambient glow and orbit rings */}
      <ellipse cx="240" cy="230" rx="215" ry="190" fill={ref('glow')} />
      <ellipse cx="240" cy="230" rx="200" ry="170" fill="none" stroke="#8d9bff" strokeOpacity="0.18" />
      <ellipse cx="240" cy="230" rx="165" ry="140" fill="none" stroke="#8d9bff" strokeOpacity="0.12" />

      {/* Laptop base */}
      <path d="M52 322h336l22 22H30l22-22Z" fill="#8fa0d8" opacity="0.9" filter={ref('shadow')} />
      <path d="M30 344h380l-6 8H36l-6-8Z" fill="#c4cdf0" />

      {/* Laptop lid */}
      <g filter={ref('shadow')}>
        <path d="M96 94h250a8 8 0 0 1 8 8l22 220H70L88 102a8 8 0 0 1 8-8Z" fill={ref('body')} />
        <path d="M108 106h230l18 206H90l18-206Z" fill={ref('screen')} />
      </g>

      {/* Screen: top bar + sidebar + folder grid */}
      <rect x="108" y="106" width="230" height="14" fill="#ffffff" opacity="0.8" />
      <circle cx="118" cy="113" r="2.2" fill="#ff7a8a" />
      <circle cx="126" cy="113" r="2.2" fill="#ffc857" />
      <circle cx="134" cy="113" r="2.2" fill="#5ed49b" />
      <rect x="108" y="120" width="42" height="192" fill="#e9ecfb" />
      {[0, 1, 2, 3].map((row) => (
        <rect key={row} x="116" y={134 + row * 16} width="26" height="5" rx="2.5" fill="#aab4e6" />
      ))}
      {[0, 1, 2].map((col) => (
        <g key={col} transform={`translate(${164 + col * 56} 138)`}>
          <path d="M0 6a4 4 0 0 1 4-4h12l5 6h24a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V6Z" fill={ref('mini')} />
          <rect x="0" y="14" width="53" height="24" rx="4" fill="#9db6ff" opacity="0.9" />
        </g>
      ))}
      {[0, 1].map((col) => (
        <g key={col} transform={`translate(${164 + col * 56} 196)`}>
          <rect width="46" height="34" rx="4" fill="#ffffff" stroke="#c9d1f3" />
          <rect x="7" y="9" width="24" height="3.5" rx="1.75" fill="#b6c0ea" />
          <rect x="7" y="17" width="32" height="3.5" rx="1.75" fill="#cfd6f3" />
          <rect x="7" y="25" width="18" height="3.5" rx="1.75" fill="#cfd6f3" />
        </g>
      ))}

      {/* Floating cloud-upload tile */}
      <g transform="translate(236 20)" filter={ref('shadow')}>
        <rect width="104" height="86" rx="22" fill={ref('tile')} />
        <rect width="104" height="86" rx="22" fill="none" stroke="#ffffff" strokeOpacity="0.35" />
        <path
          d="M34 58a14 14 0 0 1-1-27.9A19 19 0 0 1 69.6 28 15 15 0 0 1 72 58H34Z"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M52 54V38m0 0-7 7m7-7 7 7"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* PDF card */}
      <g transform="rotate(-8 90 250)" filter={ref('shadow')}>
        <rect x="30" y="196" width="104" height="96" rx="14" fill="#ffffff" />
        <path d="M110 196h10a14 14 0 0 1 14 14v10l-24-24Z" fill="#dfe4fb" />
        <rect x="42" y="214" width="46" height="5" rx="2.5" fill="#d7ddf5" />
        <rect x="42" y="226" width="62" height="5" rx="2.5" fill="#e4e8f8" />
        <rect x="46" y="244" width="60" height="32" rx="7" fill="#ee4056" />
        <text
          x="76"
          y="266"
          textAnchor="middle"
          fontFamily="Inter Variable, Inter, system-ui, sans-serif"
          fontSize="17"
          fontWeight="800"
          fill="#ffffff"
          letterSpacing="0.5"
        >
          PDF
        </text>
      </g>

      {/* Foreground folder */}
      <g filter={ref('shadow')}>
        <path d="M280 250a10 10 0 0 1 10-10h42l14 16h62a10 10 0 0 1 10 10v108a10 10 0 0 1-10 10H290a10 10 0 0 1-10-10V250Z" fill={ref('folderBack')} />
        <rect x="296" y="262" width="118" height="50" rx="6" fill="#ffffff" opacity="0.92" />
        <rect x="302" y="270" width="104" height="48" rx="6" fill="#eef0ff" />
        <path d="M268 286a12 12 0 0 1 12-12h160a12 12 0 0 1 12 12l-14 102a12 12 0 0 1-12 10H294a12 12 0 0 1-12-10L268 286Z" fill={ref('folder')} />
        <path d="M268 286a12 12 0 0 1 12-12h160a12 12 0 0 1 12 12" fill="none" stroke="#ffffff" strokeOpacity="0.4" />
      </g>
    </svg>
  )
}
