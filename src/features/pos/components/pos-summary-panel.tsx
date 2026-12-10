import { useMemo } from 'react'
import { Banknote, CircleAlert, PackageCheck, ReceiptText, Shirt } from 'lucide-react'
import { FormMessage } from '../../../components/ui/form-message'
import { ATTENTION_LABELS, attentionBucket, formatRs } from '../lib/pos'
import type { AttentionBucket } from '../types'
import type { PosBillView } from '../lib/pos'

interface PosSummaryPanelProps {
 views: PosBillView[]
 loading: boolean
 error: string | null
}

function isToday(raw: unknown): boolean {
 if (!raw) return false
 const date = new Date(String(raw))
 if (Number.isNaN(date.getTime())) return false
 const now = new Date()
 return date.getFullYear() === now.getFullYear()
 && date.getMonth() === now.getMonth()
 && date.getDate() === now.getDate()
}

function billDay(view: PosBillView): string {
 return String(view.bill.created_at ?? view.meta.requestedDate ?? '')
}

export function PosSummaryPanel({ views, loading, error }: PosSummaryPanelProps) {
 const stats = useMemo(() => {
 const today = views.filter((view) => isToday(billDay(view)))
 const bucketCounts = new Map<AttentionBucket, number>()
 let todayValue = 0
 let outstanding = 0
 let pieces = 0
 let collectedPieces = 0
 views.forEach((view) => {
 const key = attentionBucket(view)
 bucketCounts.set(key, (bucketCounts.get(key) ?? 0) + 1)
 const grand = Number(view.bill.grand_total) || 0
 const paid = Number(view.bill.paid_amount) || 0
 if (grand > paid) outstanding += grand - paid
 view.bill.items?.forEach((item: any) => {
 pieces += Number(item.quantity) || 0
 collectedPieces += Math.min(Number(item.quantity) || 0, Number(item.collectedQty ?? item.collected_qty) || 0)
 })
 })
 today.forEach((view) => {
 todayValue += Number(view.bill.grand_total) || 0
 })
 return { today, todayValue, outstanding, pieces, collectedPieces, bucketCounts }
 }, [views])

 const cards = [
 { label: "Orders today", value: String(stats.today.length), hint: `${formatRs(stats.todayValue)} billed`, Icon: ReceiptText },
 { label: "Outstanding", value: formatRs(stats.outstanding), hint: "Unpaid balance across orders", Icon: CircleAlert },
 { label: "Pieces in queue", value: String(stats.pieces), hint: `${stats.collectedPieces} already collected`, Icon: Shirt },
 { label: "Ready / done", value: String((stats.bucketCounts.get('READY') ?? 0) + (stats.bucketCounts.get('COMPLETED') ?? 0)), hint: "Ready for collection or closed", Icon: PackageCheck },
 ]

 return (
 <section className="pos-workspace pos-summary" aria-label="POS summary">
 <div className="pos-workspace__scroll">
 <header className="pos-section-head">
 <div>
 <p className="pos-eyebrow">End of shift</p>
 <h1>Summary</h1>
 </div>
 <span className="pos-count">{views.length} order{views.length === 1 ? '' : 's'} on record</span>
 </header>

 {error ? (
 <FormMessage tone="danger" heading="SUMMARY UNAVAILABLE" title={error}>
 <p>Press Refresh in the top bar to retry.</p>
 </FormMessage>
 ) : loading ? (
 <FormMessage tone="info" heading="LOADING" title="Reading saved orders for the summary.">
 <p>Numbers appear as soon as the queue finishes loading.</p>
 </FormMessage>
 ) : views.length === 0 ? (
 <FormMessage tone="info" heading="NO ORDERS" title="Nothing has been saved yet.">
 <p>Orders created from the New order tab will be counted here.</p>
 </FormMessage>
 ) : (
 <>
 <div className="pos-summary-grid">
 {cards.map(({ label, value, hint, Icon }) => (
 <div key={label} className="pos-summary-card">
 <span className="pos-summary-card__icon" aria-hidden="true"><Icon size={18} /></span>
 <div>
 <span className="pos-summary-card__label">{label}</span>
 <strong className="pos-summary-card__value">{value}</strong>
 <span className="pos-summary-card__hint">{hint}</span>
 </div>
 </div>
 ))}
 </div>

 <section className="pos-block" aria-labelledby="pos-summary-buckets">
 <div className="pos-block__head">
 <h2 id="pos-summary-buckets"><Banknote size={15} aria-hidden="true" /> Queue breakdown</h2>
 </div>
 <div className="pos-bucket-breakdown">
 {(['ASAP', 'OVERDUE', 'PARTIAL', 'READY', 'TODAY', 'TOMORROW', 'UPCOMING', 'COMPLETED'] as AttentionBucket[]).map((key) => (
 <div key={key} className={`pos-bucket-breakdown__row pos-bucket-breakdown__row--${key.toLowerCase()}`}>
 <span>{ATTENTION_LABELS[key]}</span>
 <strong>{stats.bucketCounts.get(key) ?? 0}</strong>
 </div>
 ))}
 </div>
 </section>
 </>
 )}
 </div>
 </section>
 )
}
