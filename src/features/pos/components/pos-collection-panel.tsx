import { useEffect, useMemo, useState } from 'react'
import {
  Banknote,
  CircleCheck,
  History,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
} from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { FormMessage } from '../../../components/ui/form-message'
import {
  COLLECTION_LABELS,
  PAYMENT_LABELS,
  PROCESSING_LABELS,
  availableQty,
  formatRs,
} from '../lib/pos'
import type { PosDraft } from '../types'

export interface CollectionSelection {
  lineId: string
  itemName: string
  quantity: number
}

interface PosCollectionPanelProps {
  draft: PosDraft
  actor: string
  pending: boolean
  paymentHistory: unknown[]
  onCollect: (selections: CollectionSelection[]) => void
}

function paymentLabel(row: Record<string, any>, index: number): string {
  const method = row.payment_method || row.method || row.paymentMethod || 'Payment'
  const date = row.payment_date || row.created_at || row.date
  return typeof date === 'string' && date
    ? `${String(method)} · ${new Date(date).toLocaleString('en-LK')}`
    : `${String(method)} · entry ${index + 1}`
}

export function PosCollectionPanel({
  draft,
  actor,
  pending,
  paymentHistory,
  onCollect,
}: PosCollectionPanelProps) {
  const [selected, setSelected] = useState<Record<string, number>>({})

  useEffect(() => {
    setSelected({})
  }, [draft.billId, draft.lines])

  const collectible = draft.lines.filter((line) => availableQty(line) > 0)
  const totalSelected = useMemo(
    () => Object.values(selected).reduce((sum, value) => sum + (Number(value) || 0), 0),
    [selected],
  )
  const meta = draft.meta
  const audit = meta?.audit ?? []

  const adjust = (lineId: string, max: number, delta: number) => {
    setSelected((current) => ({
      ...current,
      [lineId]: Math.max(0, Math.min(max, Number(current[lineId] || 0) + delta)),
    }))
  }

  const submit = () => {
    const selections = draft.lines
      .map((line) => ({
        lineId: line.id,
        itemName: line.itemName,
        quantity: Number(selected[line.id] || 0),
      }))
      .filter((entry) => entry.quantity > 0)
    if (selections.length) onCollect(selections)
  }

  if (!draft.billId) {
    return (
      <section className="pos-workspace pos-collection" aria-label="Collection and history">
        <div className="pos-workspace__scroll">
          <header className="pos-section-head">
            <div>
              <p className="pos-eyebrow">Independent workflow</p>
              <h1>Collections &amp; history</h1>
            </div>
          </header>
          <FormMessage
            tone="info"
            heading="NO SAVED ORDER"
            title="Save an order before recording a customer collection."
          >
            <p>Switch to New order, enter the order, and use Save order. This panel then tracks every collection event and the audit trail.</p>
          </FormMessage>
        </div>
      </section>
    )
  }

  return (
    <section className="pos-workspace pos-collection" aria-label="Collection and history">
      <div className="pos-workspace__scroll">
        <header className="pos-section-head">
          <div>
            <p className="pos-eyebrow">{draft.billNumber ?? 'Saved order'}</p>
            <h1>Collections &amp; history</h1>
          </div>
          <Button
            type="button"
            size="sm"
            variant="primary"
            loading={pending}
            disabled={pending || totalSelected === 0}
            onClick={submit}
          >
            <ReceiptText size={15} aria-hidden="true" />
            Record {totalSelected || ''} collection{totalSelected === 1 ? '' : 's'}
          </Button>
        </header>

        <div className="pos-status-grid pos-status-grid--wide" aria-label="Current independent statuses">
          <div><span>Laundry processing</span><strong>{PROCESSING_LABELS[meta?.processing ?? 'PENDING']}</strong></div>
          <div><span>Customer collection</span><strong>{COLLECTION_LABELS[meta?.collection ?? 'NOT_COLLECTED']}</strong></div>
          <div><span>Payment</span><strong>{PAYMENT_LABELS[meta?.payment ?? 'UNPAID']}</strong></div>
        </div>

        <section className="pos-block" aria-labelledby="pos-collect-title">
          <div className="pos-block__head">
            <h2 id="pos-collect-title"><PackageCheck size={15} aria-hidden="true" /> Collect items</h2>
            <span className="pos-count">{totalSelected} selected</span>
          </div>
          {collectible.length === 0 ? (
            <FormMessage tone="success" heading="ALL ITEMS COLLECTED" title="Every ordered item has been handed to the customer.">
              <p>New collection events can still be added from another saved order.</p>
            </FormMessage>
          ) : (
            <div className="pos-collection-lines">
              {collectible.map((line) => {
                const max = availableQty(line)
                const value = Number(selected[line.id] || 0)
                return (
                  <div key={line.id} className="pos-collection-line">
                    <div>
                      <strong>{line.itemName}</strong>
                      <span>{line.service || 'Service'} · {formatRs(line.unitPrice)} each</span>
                    </div>
                    <div className="pos-counter">
                      <span>To collect</span>
                      <div>
                        <button type="button" onClick={() => adjust(line.id, max, -1)} aria-label={`Remove one ${line.itemName} from collection`}>
                          <Minus size={12} aria-hidden="true" />
                        </button>
                        <strong>{value}/{max}</strong>
                        <button type="button" onClick={() => adjust(line.id, max, 1)} aria-label={`Add one ${line.itemName} to collection`}>
                          <Plus size={12} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <span className="pos-collection-line__remaining">{line.collectedQty}/{line.quantity} already collected</span>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="pos-block" aria-labelledby="pos-events-title">
          <div className="pos-block__head">
            <h2 id="pos-events-title"><ReceiptText size={15} aria-hidden="true" /> Collection events</h2>
            <span className="pos-count">{meta?.collections.length ?? 0}</span>
          </div>
          {(meta?.collections.length ?? 0) === 0 ? (
            <p className="pos-empty">No collection has been recorded yet. Partial collections are saved as separate events.</p>
          ) : (
            <div className="pos-event-list">
              {meta?.collections.map((event) => (
                <div key={event.id} className="pos-event">
                  <div className="pos-event__head">
                    <strong>{event.receiptNo}</strong>
                    <span>{new Date(event.at).toLocaleString('en-LK')}</span>
                  </div>
                  <p>{event.lines.map((entry) => `${entry.itemName} × ${entry.quantity}`).join(', ')}</p>
                  <span className="pos-event__by">Collected by {event.by || actor}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="pos-block" aria-labelledby="pos-payment-history-title">
          <div className="pos-block__head">
            <h2 id="pos-payment-history-title"><Banknote size={15} aria-hidden="true" /> Payment history</h2>
            <span className="pos-count">{paymentHistory.length}</span>
          </div>
          {paymentHistory.length === 0 ? (
            <p className="pos-empty">No payments recorded. Use the Amount paid field in the billing panel.</p>
          ) : (
            <div className="pos-event-list">
              {paymentHistory.map((row, index) => {
                const item = (row && typeof row === 'object' ? row : {}) as Record<string, any>
                return (
                  <div key={item.id ?? index} className="pos-event pos-event--payment">
                    <div className="pos-event__head">
                      <strong>{formatRs(Number(item.amount) || 0)}</strong>
                      <span>{paymentLabel(item, index)}</span>
                    </div>
                    {item.reference ? <p>Reference: {String(item.reference)}</p> : null}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="pos-block" aria-labelledby="pos-audit-title">
          <div className="pos-block__head">
            <h2 id="pos-audit-title"><History size={15} aria-hidden="true" /> Audit history</h2>
            <span className="pos-count">{audit.length}</span>
          </div>
          {audit.length === 0 ? (
            <p className="pos-empty">Status changes and collection events will appear here.</p>
          ) : (
            <div className="pos-audit-list">
              {audit.map((entry) => (
                <div key={entry.id} className="pos-audit">
                  <CircleCheck size={13} aria-hidden="true" />
                  <div>
                    <strong>{entry.action}</strong>
                    <p>{entry.detail}</p>
                    <span>{entry.actor || actor} · {new Date(entry.at).toLocaleString('en-LK')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  )
}
