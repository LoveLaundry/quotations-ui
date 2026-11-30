import { formatRs, lineDiscountAmount } from '../lib/pos'
import type { PosDraft, PosTotals } from '../types'

interface PosReceiptProps {
  draft: PosDraft
  totals: PosTotals
}

/**
 * Print-only receipt. It is mounted off-screen while the POS is in use so the
 * print hook always has stable content to render after a save.
 */
export function PosReceipt({ draft, totals }: PosReceiptProps) {
  const issuedAt = new Date()
  return (
    <div className="ll-pos-receipt">
      <div className="ll-pos-receipt__head">
        <strong>LOVE LAUNDRY</strong>
        <span>Point of Sale Receipt</span>
      </div>
      <div className="ll-pos-receipt__meta">
        <div><span>Bill</span><strong>{draft.billNumber ?? 'DRAFT'}</strong></div>
        <div><span>Date</span><strong>{issuedAt.toLocaleString('en-LK')}</strong></div>
        <div><span>Customer</span><strong>{draft.customerName || 'Walk-in customer'}</strong></div>
        {draft.customerPhone ? <div><span>Mobile</span><strong>{draft.customerPhone}</strong></div> : null}
        <div><span>Priority</span><strong>{draft.priority}</strong></div>
        {draft.requestedDate ? (
          <div><span>Expected</span><strong>{draft.requestedDate}{draft.requestedTime ? ` ${draft.requestedTime}` : ''}</strong></div>
        ) : null}
      </div>

      <table className="ll-pos-receipt__items">
        <thead>
          <tr>
            <th>Item / Service</th>
            <th>Qty</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {draft.lines.map((line) => (
            <tr key={line.id}>
              <td>
                <strong>{line.itemName}</strong>
                <span>{line.service}</span>
              </td>
              <td>{line.quantity}</td>
              <td>{formatRs(line.unitPrice)}</td>
              <td>{formatRs(line.quantity * line.unitPrice - lineDiscountAmount(line))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ll-pos-receipt__totals">
        <div><span>Subtotal</span><strong>{formatRs(totals.subtotal)}</strong></div>
        <div><span>Discount</span><strong>- {formatRs(totals.discount)}</strong></div>
        <div><span>Extra charges</span><strong>+ {formatRs(totals.extraCharges)}</strong></div>
        <div className="ll-pos-receipt__grand"><span>TOTAL</span><strong>{formatRs(totals.total)}</strong></div>
        <div><span>Paid to date</span><strong>{formatRs(totals.paid)}</strong></div>
        <div><span>Balance</span><strong>{formatRs(totals.balance)}</strong></div>
        {totals.change > 0 ? <div><span>Change</span><strong>{formatRs(totals.change)}</strong></div> : null}
      </div>

      {draft.instructions ? (
        <div className="ll-pos-receipt__notes">
          <span>Instructions</span>
          <p>{draft.instructions}</p>
        </div>
      ) : null}

      <div className="ll-pos-receipt__footer">
        <span>Thank you for choosing Love Laundry.</span>
        <span>Retain this receipt for collection.</span>
      </div>
    </div>
  )
}
