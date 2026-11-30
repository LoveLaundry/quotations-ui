import { useMemo, useState } from 'react'
import { ArrowRight, CircleAlert, Clock, PackageCheck, ReceiptText } from 'lucide-react'
import { FormMessage } from '../../../components/ui/form-message'
import {
  ATTENTION_LABELS,
  COLLECTION_LABELS,
  PAYMENT_LABELS,
  PROCESSING_LABELS,
  attentionBucket,
  formatRs,
} from '../lib/pos'
import type { AttentionBucket, PosOrderMeta } from '../types'
import type { PosBillView } from '../lib/pos'

const BUCKETS: AttentionBucket[] = [
  'ASAP',
  'OVERDUE',
  'PARTIAL',
  'READY',
  'TODAY',
  'TOMORROW',
  'UPCOMING',
  'COMPLETED',
]

interface PosAttentionBoardProps {
  views: PosBillView[]
  selectedId?: string
  loading: boolean
  onSelect: (view: PosBillView) => void
}

function dueLabel(bill: PosBillView['bill'], meta: PosOrderMeta): string {
  const raw = meta.requestedDate || bill.delivery_date
  if (!raw) return 'ASAP / no fixed date'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return 'ASAP / no fixed date'
  return date.toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function PosAttentionBoard({ views, selectedId, loading, onSelect }: PosAttentionBoardProps) {
  const [bucket, setBucket] = useState<AttentionBucket | 'ALL'>('ALL')
  const grouped = useMemo(() => {
    const byBucket = new Map<AttentionBucket, PosBillView[]>()
    views.forEach((view) => {
      const key = attentionBucket(view)
      byBucket.set(key, [...(byBucket.get(key) ?? []), view])
    })
    return byBucket
  }, [views])

  const visible = bucket === 'ALL'
    ? views
    : grouped.get(bucket) ?? []

  return (
    <section className="pos-workspace pos-attention" aria-label="Order attention board">
      <div className="pos-workspace__scroll">
        <header className="pos-section-head">
          <div>
            <p className="pos-eyebrow">Live work queue</p>
            <h1>Attention board</h1>
          </div>
          <span className="pos-count">{views.length} order{views.length === 1 ? '' : 's'}</span>
        </header>

        <div className="pos-bucket-tabs" role="group" aria-label="Filter orders by attention">
          <button
            type="button"
            className={bucket === 'ALL' ? 'is-active' : ''}
            onClick={() => setBucket('ALL')}
          >
            All <span>{views.length}</span>
          </button>
          {BUCKETS.map((key) => (
            <button
              key={key}
              type="button"
              className={bucket === key ? 'is-active' : ''}
              onClick={() => setBucket(key)}
            >
              {ATTENTION_LABELS[key]} <span>{grouped.get(key)?.length ?? 0}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <FormMessage tone="info" heading="LOADING QUEUE" title="Reading this laundry's saved orders.">
            <p>Existing order details stay available while the queue refreshes.</p>
          </FormMessage>
        ) : visible.length === 0 ? (
          <FormMessage tone="info" heading="NO ORDERS IN THIS VIEW" title="Nothing needs attention in this group right now.">
            <p>Switch to another group, or register a new order from the New order tab.</p>
          </FormMessage>
        ) : (
          <div className="pos-attention-list">
            {visible.map((view) => {
              const { bill, meta } = view
              const bucketKey = attentionBucket(view)
              return (
                <button
                  key={String(bill.id)}
                  type="button"
                  className={`pos-attention-card pos-attention-card--${bucketKey.toLowerCase()} ${
                    selectedId === String(bill.id) ? 'is-selected' : ''
                  }`}
                  onClick={() => onSelect(view)}
                >
                  <div className="pos-attention-card__top">
                    <span className="pos-chip pos-chip--bucket">{ATTENTION_LABELS[bucketKey]}</span>
                    <strong>{bill.bill_number}</strong>
                    <span className="pos-attention-card__due">
                      <Clock size={12} aria-hidden="true" /> {dueLabel(bill, meta)}
                    </span>
                  </div>
                  <div className="pos-attention-card__main">
                    <div>
                      <strong className="pos-attention-card__customer">{bill.client_name || 'Walk-in customer'}</strong>
                      <span>
                        {(bill.items ?? []).length} item{(bill.items ?? []).length === 1 ? '' : 's'}
                        {' · '}
                        {formatRs(Number(bill.grand_total) || 0)}
                      </span>
                    </div>
                    <ArrowRight size={16} aria-hidden="true" />
                  </div>
                  <div className="pos-attention-card__statuses">
                    <span title="Laundry processing">
                      <PackageCheck size={12} aria-hidden="true" /> {PROCESSING_LABELS[meta.processing]}
                    </span>
                    <span title="Customer collection">
                      <ReceiptText size={12} aria-hidden="true" /> {COLLECTION_LABELS[meta.collection]}
                    </span>
                    <span title="Payment">
                      <CircleAlert size={12} aria-hidden="true" /> {PAYMENT_LABELS[meta.payment]}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
