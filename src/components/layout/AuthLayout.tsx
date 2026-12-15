import { FileSearch, FileUp, FolderArchive, ShieldCheck } from 'lucide-react'
import { Outlet } from 'react-router-dom'

const HIGHLIGHTS = [
  { icon: FileUp, text: 'Upload and categorise PDFs and images' },
  { icon: FileSearch, text: 'Search by category, tags and date range' },
  { icon: ShieldCheck, text: 'Secure sign-in with a one-time password' },
] as const

/** Public layout for authentication screens. */
export function AuthLayout() {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary-foreground/15">
            <FolderArchive className="size-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Document Manager</span>
        </div>
        <div className="space-y-6">
          <h2 className="max-w-md text-3xl font-semibold tracking-tight">
            Every document, organised and easy to find.
          </h2>
          <ul className="space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-primary-foreground/90">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-primary-foreground/70">Document Management System</p>
      </div>

      <main className="flex items-center justify-center bg-background px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FolderArchive className="size-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Document Manager</span>
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
