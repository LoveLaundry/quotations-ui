import { Banknote, CircleCheck, CreditCard, Landmark, ReceiptText } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { FormErrorSummary } from '../../../components/ui/form-message'
import { formatRs, keypadKey } from '../lib/pos'
import type { KeypadField, PosDraft, PosTotals } from '../types'
import { PosKeypad } from './pos-keypad'

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Cash', icon: Banknote },
  { value: 'CARD', label: 'Card', icon: CreditCard },
  { value: 'BANK_TRANSFER', label: 'Bank transfer', icon: Landmark },
  { value: 'OTHER', label: 'Other', icon: ReceiptText },
] as const

interface PosBillingPanelProps {
  draft: PosDraft
  totals: PosTotals
  entry: Record<string, string>
  field: KeypadField
  errors: string[]
  savePending: boolean
  paymentPending: boolean
  onFocusField: (field: KeypadField, value: number) => void
  onKey: (key: string) => void
  onSetAmountPaid: (value: number) => void
  onPaymentMethodChange: (method: string) => void
  onSave: () => void
  onSaveAndPrint: () => void
  onRecordPayment: () => void
}

function fieldLabel(draft: PosDraft, field: KeypadField): string {
  const line = draft.lines.find((item) => item.id === field.lineId)
  switch (field.kind) {
    case 'quantity': return line ? `Quantity · ${line.itemName || 'item'}` : 'Quantity'
    case 'unitPrice': return line ? `Unit price · ${line.itemName || 'item'}` : 'Unit price'
    case 'lineDiscount': return line ? `Line discount · ${line.itemName || 'item'}` : 'Line discount'
    case 'discount': return 'Bill discount'
    case 'extraCharges': return 'Extra charges'
    case 'amountPaid': return 'Amount paid'
    default: return 'Amount'
  }
}

export function PosBillingPanel({
  draft,
  totals,
  entry,
  field,
  errors,
  savePending,
  paymentPending,
  onFocusField,
  onKey,
  onSetAmountPaid,
  onPaymentMethodChange,
  onSave,
  onSaveAndPrint,
  onRecordPayment,
}: PosBillingPanelProps) {
  const activeKey = keypadKey(field)
  const canRecord = Boolean(draft.billId) && draft.amountPaid > 0

  return (
    <aside className="pos-billing" aria-label="Checkout and billing panel">
      <div className="pos-billing__head">
        <div>
          <p className="pos-eyebrow">Checkout</p>
          <h2>Billing panel</h2>
        </div>
        <span className="pos-bill-number">
          {draft.billNumber ?? 'Number on save'}
        </span>
      </div>

      <FormErrorSummary errors={errors} id="pos-error-summary" />

      <div className="pos-totals" aria-live="polite">
        <div className="pos-total-row">
          <span>Subtotal</span>
          <span>{formatRs(totals.subtotal)}</span>
        </div>
        <button
          type="button"
          className={`pos-total-row pos-total-row--button ${field.kind === 'discount' ? 'is-active' : ''}`}
          onClick={() => onFocusField({ kind: 'discount' }, draft.discount)}
        >
          <span>Discount</span>
          <span>- {formatRs(totals.discount)}</span>
        </button>
        <button
          type="button"
          className={`pos-total-row pos-total-row--button ${field.kind === 'extraCharges' ? 'is-active' : ''}`}
          onClick={() => onFocusField({ kind: 'extraCharges' }, draft.extraCharges)}
        >
          <span>Extra charges</span>
          <span>+ {formatRs(totals.extraCharges)}</span>
        </button>

        <div className="pos-grand-total">
          <span>TOTAL</span>
          <strong>{formatRs(totals.total)}</strong>
        </div>

        <button
          type="button"
          className={`pos-total-row pos-total-row--button ${field.kind === 'amountPaid' ? 'is-active' : ''}`}
          onClick={() => onFocusField({ kind: 'amountPaid' }, draft.amountPaid)}
        >
          <span>Amount paid</span>
          <span>{formatRs(totals.paid)}</span>
        </button>
        <div className="pos-total-row pos-total-row--balance">
          <span>Balance due</span>
          <span>{formatRs(totals.balance)}</span>
        </div>
        {totals.change > 0 ? (
          <div className="pos-total-row pos-total-row--change">
            <span>Change</span>
            <span>{formatRs(totals.change)}</span>
          </div>
        ) : null}
      </div>

      <div className="pos-payment-methods" role="group" aria-label="Payment method">
        {PAYMENT_METHODS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            className={`pos-payment-method ${draft.paymentMethod === value ? 'is-active' : ''}`}
            onClick={() => onPaymentMethodChange(value)}
            aria-pressed={draft.paymentMethod === value}
            title={label}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div className="pos-entry-preview">
        <span className="pos-entry-label">Keypad target</span>
        <strong>{fieldLabel(draft, field)}</strong>
        <output aria-live="polite">{entry[activeKey] ?? '0'}</output>
      </div>

      <PosKeypad onKey={onKey} />

      <div className="pos-quick-amounts">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick cash amounts">
          {[1000, 2000, 5000].map((amount) => (
            <Button
              key={amount}
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onSetAmountPaid(amount)}
              aria-label={`Quick cash ${formatRs(amount)}`}
            >
              {formatRs(amount)}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onSetAmountPaid(Math.max(0, totals.balance || totals.total))}
          >
            Pay in full
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onFocusField({ kind: 'amountPaid' }, draft.amountPaid)}
          >
            Partial payment
          </Button>
        </div>
      </div>

      <div className="pos-checkout-actions">
        <Button type="button" variant="primary" block loading={savePending} onClick={onSave}>
          <CircleCheck size={16} aria-hidden="true" />
          Save order
        </Button>
        <Button type="button" variant="secondary" block loading={savePending} onClick={onSaveAndPrint}>
          <ReceiptText size={16} aria-hidden="true" />
          Save &amp; print bill
        </Button>
        <Button
          type="button"
          variant="outline"
          block
          loading={paymentPending}
          disabled={!canRecord || paymentPending}
          onClick={onRecordPayment}
          title={canRecord ? undefined : 'Save the order, then enter a payment amount.'}
        >
          <Banknote size={16} aria-hidden="true" />
          Record payment
        </Button>
      </div>
    </aside>
  )
}
