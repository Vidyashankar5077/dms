import { CalendarDays, FileText, Layers, UserRound } from 'lucide-react'
import { useState } from 'react'
import { ActionCards } from '@/components/dashboard/ActionCards'
import { CategoryChartCard } from '@/components/dashboard/CategoryChartCard'
import { DashboardHero } from '@/components/dashboard/DashboardHero'
import { DashboardStatCard } from '@/components/dashboard/DashboardStatCard'
import { RecentDocumentsCard } from '@/components/dashboard/RecentDocumentsCard'
import { ShareBar } from '@/components/dashboard/ShareBar'
import { RECENT_DOCUMENT_LIMIT, useDocumentCount, useRecentDocuments } from '@/hooks/useDashboardData'
import { filtersForScope } from '@/services/dashboardService'
import { searchPath } from '@/utils/searchLinks'

export default function DashboardPage() {
  const total = useDocumentCount('total')
  const month = useDocumentCount('month')
  const personal = useDocumentCount('personal')
  const professional = useDocumentCount('professional')
  const recent = useRecentDocuments()
  const [now] = useState(() => new Date())

  // A share needs two real numbers; otherwise no bar is drawn.
  const share = (part: number | null | undefined) =>
    typeof part === 'number' && typeof total.data === 'number' && total.data > 0 ? (part / total.data) * 100 : undefined
  const shareBar = (part: number | null | undefined, barClassName: string) => {
    const percent = share(part)
    return percent === undefined ? undefined : <ShareBar percent={percent} label="of total" barClassName={barClassName} />
  }

  return (
    <div className="space-y-5">
      <DashboardHero />

      <section aria-label="Statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard label="Total Documents" icon={FileText} tone="blue" source={total} caption="All categories" to={searchPath(filtersForScope('total', now))} />
        <DashboardStatCard
          label="Dated This Month"
          icon={CalendarDays}
          tone="green"
          source={month}
          to={searchPath(filtersForScope('month', now))}
          caption="By document date, not upload date"
        />
        <DashboardStatCard
          label="Personal"
          icon={UserRound}
          tone="violet"
          source={personal}
          to={searchPath(filtersForScope('personal', now))}
          footer={shareBar(personal.data, 'bg-chart-personal')}
        />
        <DashboardStatCard
          label="Professional"
          icon={Layers}
          tone="sky"
          source={professional}
          to={searchPath(filtersForScope('professional', now))}
          footer={shareBar(professional.data, 'bg-chart-professional')}
        />
      </section>

      <ActionCards />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <RecentDocumentsCard
          isPending={recent.isPending}
          error={recent.error}
          rows={recent.data}
          limit={RECENT_DOCUMENT_LIMIT}
          onRetry={() => void recent.refetch()}
        />
        <CategoryChartCard personal={personal} professional={professional} />
      </div>
    </div>
  )
}
