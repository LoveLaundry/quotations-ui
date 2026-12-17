import { Link } from 'react-router-dom'
import { ScanLine } from 'lucide-react'
import { Badge } from '../../../components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { formatDate } from '../../../lib/utils'
import { LINEN_STATUS_CONFIG, type LinenStatus } from '../../../types/linen'
import { useLinenHandoffs } from '../hooks/useLinen'

/** A status chip coloured by the same config the inventory and profile use. */
function StatusChip({ status }: { status?: string | null }) {
 const key = (status ?? '').trim().toUpperCase() as LinenStatus
 const cfg = LINEN_STATUS_CONFIG[key]
 if (!cfg) return <Badge tone="neutral" size="xs">{status?.trim() || 'Unknown'}</Badge>
 return (
 <Badge
 size="xs"
 style={{
 color: cfg.color,
 borderColor: `color-mix(in srgb, ${cfg.color} 32%, transparent)`,
 backgroundColor: `color-mix(in srgb, ${cfg.color} 12%, transparent)`,
 }}
 >
 {cfg.label}
 </Badge>
 )
}

/**
 * Linens scanned against one gate pass or delivery, as recorded in the event
 * journal. Renders quietly: an empty or unreachable journal must not compete
 * with the document the page is really about.
 */
export function ScannedLinensCard({ gatePassId, deliveryId }: { gatePassId?: string; deliveryId?: string }) {
 const { data, isLoading, isError } = useLinenHandoffs({
 gate_pass_id: gatePassId,
 delivery_id: deliveryId,
 })
 const items = data?.items ?? []

 return (
 <Card>
 <CardHeader className="border-b border-[var(--border)] pb-3">
 <div className="flex flex-wrap items-center gap-2">
 <ScanLine className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
 <CardTitle>Scanned linens</CardTitle>
 {items.length > 0 && (
 <span className="text-[11px] font-medium text-[var(--text-faint)]">
 {data?.total ?? items.length}
 </span>
 )}
 </div>
 </CardHeader>
 <CardContent className="pt-3">
 {isLoading ? (
 <p className="text-[12px] text-[var(--text-faint)]">Loading scanned linens…</p>
 ) : isError ? (
 <p className="text-[12px] text-[var(--text-faint)]">Could not load scanned linens.</p>
 ) : items.length === 0 ? (
 <p className="text-[12px] text-[var(--text-faint)]">No linens scanned against this yet.</p>
 ) : (
 <ul className="divide-y divide-[var(--surface-2)]">
 {items.map((item) => (
 <li key={item.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
 <div className="flex min-w-0 flex-wrap items-center gap-1.5">
 <Link
 to={`/linen/track/${encodeURIComponent(item.linen_id)}`}
 className="min-w-0 break-all font-mono text-[12px] font-semibold text-[var(--brand-text)] hover:underline"
 >
 {item.linen_id}
 </Link>
 <span className="flex flex-wrap items-center gap-1">
 <StatusChip status={item.from_status} />
 <span aria-hidden className="text-[10px] text-[var(--text-faint)]">→</span>
 <StatusChip status={item.to_status} />
 </span>
 </div>
 <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-faint)] sm:justify-end">
 <span className="whitespace-nowrap">{formatDate(item.timestamp ?? undefined)}</span>
 {item.user && <span className="min-w-0 truncate">· {item.user}</span>}
 </div>
 </li>
 ))}
 </ul>
 )}
 </CardContent>
 </Card>
 )
}
