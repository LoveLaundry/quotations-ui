import { describe, expect, it } from 'vitest'
import { invoiceDueDate, isInvoiceOverdue } from './invoice-due'

const DAY = 86_400_000
const created = '2026-12-01T09:00:00.000Z'

describe('invoice payment terms', () => {
  it('is due seven days after issue', () => {
    expect(invoiceDueDate(created)?.toISOString()).toBe('2026-12-08T09:00:00.000Z')
    expect(invoiceDueDate('not a date')).toBeNull()
  })

  it('is overdue only while unpaid', () => {
    const after = new Date(created).getTime() + 8 * DAY
    const before = new Date(created).getTime() + 6 * DAY
    expect(isInvoiceOverdue({ createdAt: created, paymentStatus: 'ISSUED' }, after)).toBe(true)
    expect(isInvoiceOverdue({ createdAt: created, paymentStatus: 'ISSUED' }, before)).toBe(false)
    expect(isInvoiceOverdue({ createdAt: created, paymentStatus: 'PAID' }, after)).toBe(false)
    expect(isInvoiceOverdue({ createdAt: created, paymentStatus: 'CANCELLED' }, after)).toBe(false)
    expect(isInvoiceOverdue({ createdAt: created, paymentStatus: 'PARTIALLY_PAID' }, after)).toBe(true)
  })
})
