import { useLinenStats } from '../hooks/useLinen'
import { LINEN_STATUS_CONFIG, type LinenStatus } from '../../../types/linen'
import { CUSTODY_META, CUSTODY_ORDER, custodyBreakdown, type LinenCustody } from '../lib/custody'
import { Card, CardContent } from '../../../components/ui/card'
import { StatCard } from '../../../components/ui/stat-card'
import { Skeleton } from '../../../components/ui/skeleton'
import { ErrorState } from '../../../components/ui/error-state'
import { PageHeader } from '../../../components/ui/page-header'
import { Button } from '../../../components/ui/button'
import { Badge } from '../../../components/ui/badge'
import { Link } from 'react-router-dom'
import { Package, Droplets, Clock, ScanLine, Tags, Boxes, ArrowRightLeft } from 'lucide-react'

const STATUS_ORDER: LinenStatus[] = [
 'IN_STOCK', 'AT_CLIENT', 'COLLECTED', 'AT_LAUNDRY',
 'WASHING', 'DRYING', 'PRESSING', 'READY',
 'DELIVERED', 'MISSING', 'DAMAGED', 'RETIRED',
]

/** Bar colour per custody tone; the label and badge use CUSTODY_META. */
const CUSTODY_BAR_TONE: Record<(typeof CUSTODY_META)[LinenCustody]['tone'], string> = {
 neutral: 'bg-[var(--text-faint)]',
 success: 'bg-[var(--success-text)]',
 warning: 'bg-[var(--warning-text)]',
 danger: 'bg-[var(--danger-text)]',
}

export default function LinenDashboard() {
 const { data: stats, isLoading, isError } = useLinenStats()

 if (isLoading) return (
 <div className="space-y-6">
 <PageHeader title="Linen Tracking" breadcrumb={[{ label: 'Linen' }, { label: 'Dashboard' }]} />
 <div className="motion-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
 {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
 </div>
 <div className="motion-stagger grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
 {Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
 </div>
 </div>
 )

 if (isError || !stats) return <ErrorState />

 const statusCounts: Record<string, number> = Object.fromEntries(
 STATUS_ORDER.map(status => [status, (stats as unknown as Record<string, number>)[status.toLowerCase()] ?? 0]),
 )
 const custodyCounts = custodyBreakdown(stats.custody, statusCounts)
 const custodyTotal = CUSTODY_ORDER.reduce((sum, group) => sum + custodyCounts[group], 0)
 const custodyShare = (count: number) => (custodyTotal ? Math.round((count / custodyTotal) * 100) : 0)

 return (
 <div className="space-y-6">
 <PageHeader
 title="Linen Tracking"
 subtitle="Overview of all linen assets across clients and statuses"
 breadcrumb={[{ label: 'Linen' }, { label: 'Dashboard' }]}
 actions={
 <div className="flex flex-wrap gap-2">
 <Link to="/linen/scanner"><Button variant="secondary" size="sm"><ScanLine size={14} className="mr-1.5" />Scan</Button></Link>
 <Link to="/linen/session"><Button variant="secondary" size="sm"><ArrowRightLeft size={14} className="mr-1.5" />Session</Button></Link>
 <Link to="/linen/tags"><Button variant="secondary" size="sm"><Tags size={14} className="mr-1.5" />Generate tags</Button></Link>
 <Link to="/linen/inventory"><Button variant="secondary" size="sm"><Boxes size={14} className="mr-1.5" />Inventory</Button></Link>
 </div>
 }
 />

 {/* Summary stat cards */}
 <div className="motion-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
 <StatCard label="Total Linens" value={stats.total.toLocaleString()} icon={<Package size={22} />} description="All tracked items" />
 <StatCard label="Total Wash Cycles" value={stats.total_wash_cycles.toLocaleString()} icon={<Droplets size={22} />} description="Across all items" />
 <StatCard label="Recently Scanned" value={stats.recently_scanned.toLocaleString()} icon={<Clock size={22} />} description="Last 24 hours" />
 </div>

 {/* Where the linen physically is, grouped by holder */}
 <div>
 <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3 uppercase tracking-wide">Custody Distribution</h2>
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-4 space-y-4">
 <div
 className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]"
 role="img"
 aria-label="Linen custody distribution"
 >
 {CUSTODY_ORDER.map(group => {
 const count = custodyCounts[group]
 if (!count || !custodyTotal) return null
 return (
 <div
 key={group}
 className={CUSTODY_BAR_TONE[CUSTODY_META[group].tone]}
 style={{ width: `${(count / custodyTotal) * 100}%` }}
 title={`${CUSTODY_META[group].label}: ${count}`}
 />
 )
 })}
 </div>
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
 {CUSTODY_ORDER.map(group => {
 const meta = CUSTODY_META[group]
 const count = custodyCounts[group]
 // `unknown` has no server-side filter; the others open the inventory pre-filtered.
 const to = group === 'unknown' ? '/linen/inventory' : `/linen/inventory?custody=${group}`
 return (
 <Link
 key={group}
 to={to}
 className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 transition-colors hover:border-[var(--border-2)] hover:bg-[var(--surface-hover)]"
 >
 <Badge tone={meta.tone} dot>{meta.label}</Badge>
 <div className="mt-2 flex items-baseline justify-between gap-2">
 <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums">{count.toLocaleString()}</p>
 <span className="text-xs text-[var(--text-muted)] tabular-nums">{custodyShare(count)}%</span>
 </div>
 </Link>
 )
 })}
 </div>
 </CardContent>
 </Card>
 </div>

 {/* Status breakdown */}
 <div>
 <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3 uppercase tracking-wide">Status Breakdown</h2>
 <div className="motion-stagger grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
 {STATUS_ORDER.map(status => {
 const cfg = LINEN_STATUS_CONFIG[status]
 const value = statusCounts[status] ?? 0
 return (
 <Card key={status} className="group border border-[var(--border)] shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 hover:border-[var(--border-2)]">
 <CardContent className="p-4 flex items-center gap-3">
 <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: cfg.color }} />
 <div className="min-w-0">
 <p className="text-[11px] font-medium text-[var(--text-muted)] truncate group-hover:text-[var(--text-secondary)] transition-colors">{cfg.label}</p>
 <p className="text-lg font-bold transition-colors" style={{ color: cfg.color }}>{value.toLocaleString()}</p>
 </div>
 </CardContent>
 </Card>
 )
 })}
 </div>
 </div>
 </div>
 )
}
