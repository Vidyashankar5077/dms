import { Crown, ShieldCheck, Users, Zap, type LucideIcon } from 'lucide-react'

const FEATURES: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: ShieldCheck, title: 'Role-based Access', text: 'Control user permissions' },
  { icon: Users, title: 'Secure Access', text: 'Manage active users' },
  { icon: Zap, title: 'Simple & Fast', text: 'Create users in seconds' },
]

/** Closing banner: what user management is for. Descriptive only; none of it is wired to a backend here. */
export function UserFeatures() {
  return (
    <section
      aria-labelledby="user-features-title"
      className="rounded-xl bg-linear-to-r from-[oklch(0.96_0.03_285)] via-[oklch(0.97_0.02_275)] to-white p-4 ring-1 ring-indigo-200/70 sm:p-5"
    >
      <div className="grid gap-4 lg:grid-cols-[1.15fr_repeat(3,1fr)] lg:items-center">
        <div className="flex items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-100">
            <Crown className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 id="user-features-title" className="text-base font-semibold tracking-tight">
              User Management Features
            </h2>
            <p className="text-[13px] text-muted-foreground">Manage access and keep your DMS secure.</p>
          </div>
        </div>

        <ul className="contents">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li
              key={title}
              className="flex items-center gap-3 lg:border-l lg:border-indigo-200/70 lg:pl-5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-100">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-[13px] text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Intended capabilities. In this front-end demonstration none of them is connected to a server.
      </p>
    </section>
  )
}
