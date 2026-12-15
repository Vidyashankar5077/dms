import { CloudUpload, Search, ShieldCheck, Tag, type LucideIcon } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { AllsoftLogo } from '@/components/auth/AllsoftLogo'
import { AuthIllustration } from '@/components/auth/AuthIllustration'

interface Feature {
  icon: LucideIcon
  title: string
  description: string
}

const FEATURES: readonly Feature[] = [
  { icon: CloudUpload, title: 'Upload & Categorize', description: 'Store PDFs and images with proper classification' },
  { icon: Search, title: 'Powerful Search', description: 'Find documents by category, tags and date range' },
  { icon: Tag, title: 'Smart Tagging', description: 'Use tags for quick and easy identification' },
  { icon: ShieldCheck, title: 'Secure Access', description: 'One-time password (OTP) based sign in' },
]

/**
 * Public layout for authentication screens: a dark brand panel (compact banner
 * below `lg`) beside a light panel that hosts the routed form card.
 */
export function AuthLayout() {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.45fr_1fr]">
      <aside className="relative isolate overflow-hidden rounded-b-[2rem] bg-[linear-gradient(155deg,#08113d_0%,#0f1d6b_55%,#0a1548_100%)] px-6 pt-5 pb-14 text-white sm:px-10 sm:pt-6 lg:flex lg:flex-col lg:rounded-none lg:px-12 lg:py-10 xl:px-14">
        {/* Decorative background: soft glows and flowing lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_75%_45%,rgba(99,102,241,0.32),transparent_55%),radial-gradient(circle_at_0%_0%,rgba(56,189,248,0.12),transparent_40%)]"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 800 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden h-44 w-full opacity-50 lg:block"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path
              key={i}
              d={`M0 ${150 + i * 9} C 160 ${60 + i * 12}, 300 ${230 - i * 6}, 480 ${140 + i * 5} S 720 ${70 + i * 10}, 800 ${110 + i * 8}`}
              fill="none"
              stroke="#8d9bff"
              strokeOpacity={0.22 - i * 0.025}
              strokeWidth="1"
            />
          ))}
        </svg>

        <header className="flex items-center gap-3">
          <AllsoftLogo />
          <span aria-hidden="true" className="h-6 w-px bg-white/25" />
          <span className="text-xs font-medium text-white/85 sm:text-[13px]">Document Management System</span>
        </header>

        <div className="relative mt-6 flex flex-1 flex-col justify-center lg:mt-10">
          <h2 className="max-w-md text-xl leading-tight font-semibold tracking-tight sm:text-2xl lg:text-[1.75rem] xl:text-[2rem] xl:leading-[1.2]">
            Manage, Organize &amp; Find Documents{' '}
            <span className="bg-linear-to-r from-[#a5b4fc] to-[#8b7cf6] bg-clip-text text-transparent">
              Effortlessly
            </span>
          </h2>

          <p className="mt-4 hidden max-w-sm text-[13px] leading-relaxed text-white/75 lg:block">
            A secure and intelligent document management platform for your personal and professional files.
          </p>

          <ul className="mt-8 hidden max-w-[18rem] space-y-4 lg:block 2xl:max-w-xs">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-white/15 backdrop-blur-sm">
                  <Icon className="size-4 text-white/90" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-[13px] font-semibold">{title}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-white/65">{description}</span>
                </span>
              </li>
            ))}
          </ul>

          <AuthIllustration className="pointer-events-none absolute top-1/2 right-[-0.5rem] hidden w-[14rem] -translate-y-1/2 xl:block 2xl:right-2 2xl:w-[19rem]" />
        </div>

        <div aria-hidden="true" className="mt-8 hidden items-center justify-center gap-1.5 lg:flex">
          <span className="h-1 w-4 rounded-full bg-white" />
          <span className="size-1.5 rounded-full bg-white/40" />
          <span className="size-1.5 rounded-full bg-white/40" />
        </div>
      </aside>

      <main className="relative isolate flex items-start justify-center bg-[linear-gradient(180deg,#f6f7ff_0%,#eceefe_100%)] px-4 pb-12 sm:px-8 lg:items-center lg:py-12">
        {/* Clipped wrapper so the waves never clip the card (which overlaps the banner on small screens). */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <svg viewBox="0 0 700 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-40 w-full">
            <path d="M0 140C140 60 300 40 460 90S650 130 700 80V200H0Z" fill="#c9cdfb" opacity="0.35" />
            <path d="M0 175C160 120 330 110 480 150S660 170 700 130V200H0Z" fill="#aeb4f6" opacity="0.3" />
          </svg>
        </div>
        <div className="relative z-10 -mt-12 w-full max-w-[26rem] lg:mt-0">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
