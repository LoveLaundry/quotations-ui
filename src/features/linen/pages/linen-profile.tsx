import { useParams } from 'react-router-dom'
import { useState } from 'react'
import { Loader2, Printer } from 'lucide-react'
import { useLinen, useLinenEvents, useScanLinen } from '../hooks/useLinen'
import { LinenTagFull } from '../components/linen-tag'
import { TagPrintDialog } from '../components/tag-print-dialog'
import { useTagPrintOptions } from '../hooks/useTagPrintOptions'
import { SCAN_ACTIONS, LINEN_STATUS_CONFIG, type LinenStatus } from '../../../types/linen'
import { buildTagPrintHtml, openTagPrintWindow, qrSvgString, barcodeSvgString, type PrintableTag } from '../lib/tag-print'
import { markPrintedBatch } from '../lib/printed-tags'
import { CUSTODY_META, custodyOf, isCustodyHandover } from '../lib/custody'
import { Card, CardContent } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { ErrorState } from '../../../components/ui/error-state'
import { Badge } from '../../../components/ui/badge'
import { FilterBar } from '../../../components/ui/filter-bar'
import { FilterChip } from '../../../components/ui/filter-chip'
import { PageHeader } from '../../../components/ui/page-header'
import { formatDate } from '../../../lib/utils'
import { formatDayMonthYear, todayISO } from '../../../lib/time'
import { toast } from 'sonner'

type HistoryFilter = 'all' | 'handover'

/** A status chip coloured by the same config the inventory and track pages use. */
function LinenStatusChip({ status }: { status?: string | null }) {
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

/** Which side recorded the event; only shown when the server sent it. */
function ActorSideChip({ side }: { side?: string | null }) {
 const value = (side ?? '').trim()
 if (!value) return null
 const upper = value.toUpperCase()
 if (upper === 'HOTEL') return <Badge tone="success" size="xs" dot>Hotel</Badge>
 if (upper === 'LAUNDRY') return <Badge tone="warning" size="xs" dot>Laundry</Badge>
 return <Badge tone="neutral" size="xs">{value}</Badge>
}

export default function LinenProfile() {
 const { id } = useParams<{ id: string }>()
 const { data: linen, isLoading, isError } = useLinen(id)
 const { data: events } = useLinenEvents(id)
 const scanMutation = useScanLinen()
 const [pendingAction, setPendingAction] = useState<string | null>(null)
 const [printOpen, setPrintOpen] = useState(false)
 const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all')
 const { options: printOptions, setOptions: setPrintOptions, resolved: resolvedPrintOptions } = useTagPrintOptions()

 if (isLoading) return (
 <div className="space-y-4">
 <Skeleton className="h-8 w-48 rounded-lg" />
 <div className="flex flex-col gap-5 lg:flex-row">
 <Skeleton className="w-full max-w-80 h-96 rounded-xl" />
 <div className="flex-1 space-y-4"><Skeleton className="h-48 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>
 </div>
 </div>
 )
 if (isError || !linen) return <ErrorState />

 const stCfg = LINEN_STATUS_CONFIG[linen.status as LinenStatus] ?? { label: linen.status, color: 'var(--text-muted)', bg: 'var(--surface-3)' }
 const custody = CUSTODY_META[custodyOf(linen.status)]
 const historyEvents = events?.items ?? []
 const handoverEvents = historyEvents.filter(evt => isCustodyHandover(evt.from_status, evt.to_status))
 const shownEvents = historyFilter === 'handover' ? handoverEvents : historyEvents

 const handlePrintLabel = () => {
  if (!linen) return
  const printable: PrintableTag[] = [{
  linen_id: linen.linen_id,
  qrSvg: qrSvgString(linen.linen_id, resolvedPrintOptions.qrSize),
  barcodeSvg: barcodeSvgString(linen.linen_id, 30),
  hotel_name: linen.client_name,
  }]
  openTagPrintWindow(buildTagPrintHtml(
  printable,
  `Printed ${formatDayMonthYear(todayISO())}`,
  `${linen.client_name || 'Love Laundry'} — Linen Tags`,
  printOptions,
  ))
  markPrintedBatch(printable)
  }

 const handleQuickAction = (action: string) => {
 if (!id) return
 setPendingAction(action)
 scanMutation.mutate(
 { docId: id, payload: { action } },
 {
 onSuccess: () => {
 const label = SCAN_ACTIONS.find(a => a.value === action)?.label ?? action
 toast.success(`${label} — ${linen.linen_id}`)
 },
 onSettled: () => setPendingAction(null),
 }
 )
 }

 return (
 <div className="space-y-5">
 <PageHeader
 title={linen.linen_id}
 breadcrumb={[
 { label: 'Linen', href: '/linen' },
 { label: 'Inventory', href: '/linen/inventory' },
 { label: linen.linen_id },
 ]}
 />

 <div className="flex flex-col lg:flex-row gap-5">
 {/* Left column — QR, Barcode, Status, Actions */}
 <div className="lg:w-80 space-y-4">
 {/* QR + CODE128 + ID — the same tag the printer produces */}
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-6">
 <LinenTagFull code={linen.linen_id} />
 </CardContent>
 </Card>

 {/* Status */}
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-4">
 <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-2">Current Status</p>
 <div className="flex items-center gap-2.5">
 <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: stCfg.color }} />
 <span className="text-lg font-bold" style={{ color: stCfg.color }}>{stCfg.label}</span>
 <Badge tone={custody.tone} dot>{custody.label}</Badge>
 </div>
 {linen.location && <p className="text-xs text-[var(--text-muted)] mt-1.5">Location: {linen.location}</p>}
 </CardContent>
 </Card>

 {/* Quick Actions */}
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-4">
 <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">Quick Actions</p>
 <Button onClick={() => setPrintOpen(true)} className="w-full min-h-11 mb-3" disabled={scanMutation.isPending}>
 <Printer size={14} className="mr-2" />
 Generate Label
 </Button>
 <div className="grid grid-cols-2 gap-2">
 {SCAN_ACTIONS.map(sa => (
 <Button
 key={sa.value}
 variant="outline"
 size="sm"
 className="text-xs justify-start min-h-10 focus:ring-2 focus:ring-[var(--danger)]/20"
 style={{ borderColor: sa.color + '30', color: sa.color }}
 onClick={() => handleQuickAction(sa.value)}
 disabled={scanMutation.isPending}
 >
 {pendingAction === sa.value && <Loader2 size={12} className="animate-spin mr-1.5" />}
 {sa.label}
 </Button>
 ))}
 </div>
 </CardContent>
 </Card>
 </div>

  <TagPrintDialog
  open={printOpen}
  onOpenChange={setPrintOpen}
  options={printOptions}
  onOptionsChange={setPrintOptions}
  count={1}
  onPrint={handlePrintLabel}
  disabled={false}
  />

 {/* Right column — Details + History */}
 <div className="flex-1 space-y-4">
 {/* Item details */}
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-5">
 <h2 className="text-base font-bold text-[var(--text-primary)] mb-4" style={{ fontFamily: '"Spectral", Georgia, serif' }}>Item Details</h2>
 <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
 {[
 ['Category', linen.category],
 ['Item Type', linen.item_type],
 ['Client', linen.client_name],
 ['Department', linen.department || '—'],
 ['Size', linen.size || '—'],
 ['Color', linen.color || '—'],
 ['Condition', linen.condition],
 ['Wash Count', String(linen.wash_count)],
 ['Last Washed', linen.last_washed_date ? formatDate(linen.last_washed_date) : '—'],
 ['Created', formatDate(linen.created_at)],
 ['Last Updated', formatDate(linen.updated_at)],
 ['Retirement', linen.retirement_date ? formatDate(linen.retirement_date) : '—'],
 ].map(([label, value]) => (
 <div key={label}>
 <p className="text-[11px] text-[var(--text-muted)] font-medium uppercase tracking-wide">{label}</p>
 <p className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">{value}</p>
 </div>
 ))}
 </div>
 {linen.notes && (
 <div className="mt-4 p-3 bg-[var(--surface)] rounded-lg border border-[var(--border)]">
 <p className="text-[11px] text-[var(--text-muted)] font-medium uppercase mb-1">Notes</p>
 <p className="text-sm text-[var(--text-primary)]">{linen.notes}</p>
 </div>
 )}
 </CardContent>
 </Card>

 {/* Movement history */}
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-5">
 <h2 className="text-base font-bold text-[var(--text-primary)] mb-4" style={{ fontFamily: '"Spectral", Georgia, serif' }}>Movement History</h2>
 <FilterBar className="mb-4">
 <FilterChip label="All events" count={historyEvents.length} active={historyFilter === 'all'} onClick={() => setHistoryFilter('all')} />
 <FilterChip label="Handovers only" count={handoverEvents.length} active={historyFilter === 'handover'} onClick={() => setHistoryFilter('handover')} />
 </FilterBar>
 {shownEvents.length ? (
 <div className="space-y-0">
 {shownEvents.map((evt, i) => {
 const toCfg = LINEN_STATUS_CONFIG[evt.to_status as LinenStatus] ?? { label: evt.to_status, color: 'var(--text-muted)' }
 return (
 <div key={evt.id} className="flex gap-3 relative pb-4 last:pb-0">
 {i < shownEvents.length - 1 && <div className="absolute left-[7px] top-5 bottom-0 w-px bg-[var(--border)]" />}
 <div className="w-[15px] h-[15px] rounded-full border-2 flex-shrink-0 mt-0.5 z-10" style={{ borderColor: toCfg.color, backgroundColor: i === 0 ? toCfg.color : 'var(--ll-white)' }} />
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-1.5 flex-wrap">
 <LinenStatusChip status={evt.from_status} />
 <span aria-hidden className="text-xs text-[var(--text-muted)]">→</span>
 <LinenStatusChip status={evt.to_status} />
 {isCustodyHandover(evt.from_status, evt.to_status) && <Badge tone="warning" size="xs">Handover</Badge>}
 </div>
 <p className="text-xs text-[var(--text-muted)] mt-1 flex items-center gap-1.5 flex-wrap">
 <ActorSideChip side={evt.actor_side} />
 <span>{formatDate(evt.timestamp)}</span>
 {evt.user && <span>· {evt.user}</span>}
 {evt.location && <span>· {evt.location}</span>}
 </p>
 {evt.notes && <p className="text-xs text-[var(--text-secondary)] mt-0.5 italic">{evt.notes}</p>}
 </div>
 </div>
 )
 })}
 </div>
 ) : historyFilter === 'handover' ? (
 <p className="text-sm text-[var(--text-muted)]">No custody handovers recorded for this tag.</p>
 ) : (
 <p className="text-sm text-[var(--text-muted)]">No history yet</p>
 )}
 </CardContent>
 </Card>
 </div>
 </div>
 </div>
 )
}
