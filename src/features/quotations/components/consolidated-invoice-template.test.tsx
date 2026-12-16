import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ConsolidatedInvoiceTemplate } from './consolidated-invoice-template'
import type { Bill } from '../../../types/bill'

const bill: Bill = {
  id: 'bill-1',
  quotation_id: 'q1',
  client_name: 'Grand Hotel',
  items: [
    { item_name: 'Bed sheet', unit_price: 150, quantity: 10, line_total: 1500, unit: 'pcs' },
    { item_name: 'Curtain', unit_price: 80, quantity: 5, line_total: 400, piece_count: 3, unit: 'kg' },
  ],
  total_quantity: 15,
  total_amount: 1900,
  grand_total: 1900,
  paid_amount: 400,
  outstanding_amount: 1500,
  created_at: '2026-01-01T00:00:00.000Z',
}

describe('consolidated invoice template', () => {
  it('prints a price breakdown for every item', () => {
    const html = renderToStaticMarkup(
      <ConsolidatedInvoiceTemplate
        bills={[bill]}
        invoiceNo="INV-1"
        dateFrom="2026-01-01"
        dateTo="2026-01-31"
      />,
    )

    expect(html).toContain('Item price breakdown')
    expect(html).toContain('Bed sheet')
    expect(html).toContain('150.00')
    expect(html).toContain('1,500.00')
    expect(html).toContain('Curtain')
    expect(html).toContain('80.00')
    expect(html).toContain('400.00')
    expect(html).toContain('ITEM SUBTOTAL')
    expect(html).toContain('1,900.00')
  })

  it('shows a rate range when lines of one item disagree', () => {
    const second: Bill = {
      ...bill,
      id: 'bill-2',
      items: [{ item_name: 'Bed sheet', unit_price: 200, quantity: 2, line_total: 400, unit: 'pcs' }],
      grand_total: 400,
      total_amount: 400,
    }
    const html = renderToStaticMarkup(
      <ConsolidatedInvoiceTemplate bills={[bill, second]} invoiceNo="INV-2" />,
    )
    expect(html).toContain('150.00 – 200.00')
  })
})
