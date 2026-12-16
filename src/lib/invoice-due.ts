/** Payment terms shared by the invoice list and detail views. */
export const INVOICE_PAYMENT_TERM_DAYS = 7

export function invoiceDueDate(
  createdAt: string,
  termDays = INVOICE_PAYMENT_TERM_DAYS,
): Date | null {
  const created = new Date(createdAt)
  if (Number.isNaN(created.getTime())) return null
  return new Date(created.getTime() + termDays * 86_400_000)
}

/** Unpaid past its term. Paid and cancelled invoices never are. */
export function isInvoiceOverdue(
  input: { createdAt: string; paymentStatus?: string },
  now = Date.now(),
): boolean {
  const status = (input.paymentStatus ?? 'ISSUED').toUpperCase()
  if (status === 'PAID' || status === 'CANCELLED') return false
  const due = invoiceDueDate(input.createdAt)
  return due ? now > due.getTime() : false
}
