/**
 * Consolidated invoice records.
 *
 * The invoice generator prints a document but the platform has no persisted
 * invoice resource yet. Until there is a server endpoint, generated invoices
 * are recorded in this browser so the Invoices list can show what was created.
 * The record stores a snapshot of the bill rows that were on the invoice, so a
 * saved invoice can be reopened and reprinted without depending on live bill
 * data (which changes as payments come in).
 */
import type { Bill } from '../types/bill'

/** Full bill snapshot: the print templates need line items and addresses too. */
export type ConsolidatedInvoiceBill = Bill

export interface ConsolidatedInvoiceRecord {
  id: string
  invoiceNo: string
  createdAt: string
  /** bill-service invoice id once the record has been stored on the server. */
  serverId?: string
  /** Last known server payment state (ISSUED, PARTIALLY_PAID, PAID). */
  paymentStatus?: string
  /** Set when the invoice is soft-deleted; the record is kept for audit. */
  deletedAt?: string
  dateFrom: string
  dateTo: string
  bills: ConsolidatedInvoiceBill[]
  totalBilled: number
  totalPaid: number
  totalOutstanding: number
  /** Print-template metadata kept so a saved invoice reprints identically. */
  clientAddress?: string
  managerSignature?: string
  includePrefix?: boolean
  /** When false, invoice is printed as a cash/cashed invoice (no bank payment details). */
  includePaymentDetails?: boolean
  bankDetails?: {
    bankName: string
    branch: string
    accountName: string
    accountNumber: string
  }
}

/** A server invoice, shaped for display (bill-service returns more fields). */
export interface ServerInvoiceSummary {
  id: string
  invoice_no: string
  client_name?: string
  bill_ids: string[]
  total_amount: number
  total_paid: number
  total_outstanding: number
  payment_status?: string
  status?: string
  date_from?: string | null
  date_to?: string | null
  created_at: string
}

/** A local record, or a server invoice this browser has not materialised. */
export interface InvoiceDisplayRecord extends ConsolidatedInvoiceRecord {
  remoteOnly?: boolean
  remoteClientName?: string
  serverBillIds?: string[]
}

/**
 * Copy the server's authoritative identity onto a local snapshot.
 *
 * The invoice number is minted in the browser from the local record count, so
 * two browsers (or a browser whose storage was cleared) can mint the same
 * number for different bills. bill-service then keeps the number only when the
 * bill set is identical and otherwise assigns a fresh one. Keeping the local
 * number after that would list the invoice twice - once locally, once as a
 * server-only record - and pair the local snapshot with whatever other invoice
 * happens to hold that number, so the server's number always wins.
 */
export function applyServerInvoice(
  record: ConsolidatedInvoiceRecord,
  server: Pick<ServerInvoiceSummary, 'id' | 'invoice_no' | 'payment_status'>,
): ConsolidatedInvoiceRecord {
  return {
    ...record,
    invoiceNo: server.invoice_no || record.invoiceNo,
    serverId: server.id,
    paymentStatus: server.payment_status ?? record.paymentStatus,
  }
}

/**
 * Local records overlaid with the server's money state, plus every server
 * invoice this browser has never saved (newest first, matched by number).
 */
export function mergeInvoiceRecords(
  local: ConsolidatedInvoiceRecord[],
  server: ServerInvoiceSummary[],
): InvoiceDisplayRecord[] {
  const localByNumber = new Map(local.map((record) => [record.invoiceNo, record]))
  const seen = new Set(localByNumber.keys())
  const merged: InvoiceDisplayRecord[] = local.map((record) => {
    const match = server.find((invoice) => invoice.invoice_no === record.invoiceNo)
    if (!match) return record
    return {
      ...record,
      serverId: record.serverId ?? match.id,
      paymentStatus: match.payment_status,
      totalPaid: match.total_paid,
      totalOutstanding: match.total_outstanding,
    }
  })
  for (const invoice of server) {
    if (seen.has(invoice.invoice_no)) continue
    seen.add(invoice.invoice_no)
    merged.push({
      id: `remote:${invoice.id}`,
      invoiceNo: invoice.invoice_no,
      createdAt: invoice.created_at,
      serverId: invoice.id,
      paymentStatus: invoice.payment_status,
      dateFrom: invoice.date_from ?? '',
      dateTo: invoice.date_to ?? '',
      bills: [],
      totalBilled: invoice.total_amount,
      totalPaid: invoice.total_paid,
      totalOutstanding: invoice.total_outstanding,
      remoteOnly: true,
      remoteClientName: invoice.client_name,
      serverBillIds: invoice.bill_ids,
    })
  }
  return merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
}

const STORAGE_KEY = 'lovelaundry.consolidated-invoices.v1'

const isRecord = (value: unknown): value is ConsolidatedInvoiceRecord => {
  if (!value || typeof value !== 'object') return false
  const r = value as Partial<ConsolidatedInvoiceRecord>
  return typeof r.id === 'string' && typeof r.invoiceNo === 'string' &&
    typeof r.createdAt === 'string' && Array.isArray(r.bills) &&
    (r.deletedAt === undefined || typeof r.deletedAt === 'string')
}

function readAll(): ConsolidatedInvoiceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isRecord)
  } catch {
    return []
  }
}

function writeAll(records: ConsolidatedInvoiceRecord[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
    window.dispatchEvent(new Event('lovelaundry:consolidated-invoices'))
    return true
  } catch {
    // Browser storage can be unavailable (private mode / quota). Printing must
    // still work when the record cannot be kept, so callers get a boolean.
    return false
  }
}

/** Newest first, including soft-deleted records. */
export function listAllConsolidatedInvoices(): ConsolidatedInvoiceRecord[] {
  return readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Newest first. */
export function listConsolidatedInvoices(): ConsolidatedInvoiceRecord[] {
  return listAllConsolidatedInvoices().filter(r => !r.deletedAt)
}

export function getConsolidatedInvoice(id: string): ConsolidatedInvoiceRecord | undefined {
  return readAll().find(r => r.id === id && !r.deletedAt)
}

export function saveConsolidatedInvoice(record: ConsolidatedInvoiceRecord): boolean {
  const existing = readAll().filter(r => r.id !== record.id)
  existing.push(record)
  return writeAll(existing)
}

export function softDeleteConsolidatedInvoice(id: string): ConsolidatedInvoiceRecord | undefined {
  const records = readAll()
  const record = records.find(r => r.id === id && !r.deletedAt)
  if (!record) return undefined
  const deleted: ConsolidatedInvoiceRecord = { ...record, deletedAt: new Date().toISOString() }
  writeAll(records.map(r => (r.id === id ? deleted : r)))
  return deleted
}

export function restoreConsolidatedInvoice(id: string): ConsolidatedInvoiceRecord | undefined {
  const records = readAll()
  const record = records.find(r => r.id === id && r.deletedAt)
  if (!record) return undefined
  const restored: ConsolidatedInvoiceRecord = { ...record, deletedAt: undefined }
  writeAll(records.map(r => (r.id === id ? restored : r)))
  return restored
}

export function totalOf(record: ConsolidatedInvoiceRecord): number {
  return record.totalOutstanding
}

export function customersOf(record: ConsolidatedInvoiceRecord): string {
  const names = [...new Set(record.bills.map(b => b.client_name).filter(Boolean))]
  if (names.length === 0) return '—'
  return names.length <= 2 ? names.join(', ') : `${names[0]}, ${names[1]} +${names.length - 2}`
}

/** Build a record from the current generator state. */
export function recordFromBills(input: {
  dateFrom: string
  dateTo: string
  bills: ConsolidatedInvoiceBill[]
  invoiceNo: string
  /** Reuse the id when the same on-screen invoice is saved and then printed. */
  id?: string
  createdAt?: string
  clientAddress?: string
  managerSignature?: string
  includePrefix?: boolean
  includePaymentDetails?: boolean
  bankDetails?: ConsolidatedInvoiceRecord['bankDetails']
}): ConsolidatedInvoiceRecord {
  const totalBilled = input.bills.reduce((s, b) => s + (b.grand_total ?? b.total_amount ?? 0), 0)
  const totalPaid = input.bills.reduce((s, b) => s + (b.paid_amount ?? 0), 0)
  const totalOutstanding = input.bills.reduce(
    (s, b) => s + (b.outstanding_amount ?? (b.grand_total ?? b.total_amount) ?? 0), 0,
  )
  return {
    id: input.id ?? `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    invoiceNo: input.invoiceNo,
    createdAt: input.createdAt ?? new Date().toISOString(),
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    bills: input.bills,
    totalBilled,
    totalPaid,
    totalOutstanding,
    clientAddress: input.clientAddress,
    managerSignature: input.managerSignature,
    includePrefix: input.includePrefix,
    includePaymentDetails: input.includePaymentDetails,
    bankDetails: input.bankDetails,
  }
}
