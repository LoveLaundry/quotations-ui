import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyServerInvoice,
  getConsolidatedInvoice,
  listAllConsolidatedInvoices,
  listConsolidatedInvoices,
  mergeInvoiceRecords,
  recordFromBills,
  restoreConsolidatedInvoice,
  saveConsolidatedInvoice,
  softDeleteConsolidatedInvoice,
  type ConsolidatedInvoiceRecord,
} from './consolidated-invoices'
import type { Bill } from '../types/bill'

const STORAGE_KEY = 'lovelaundry.consolidated-invoices.v1'

function bill(id: string): Bill {
  return {
    id,
    quotation_id: `q-${id}`,
    client_name: 'Test Customer',
    items: [{ item_name: 'Shirt', unit_price: 10, quantity: 1, line_total: 10 }],
    total_quantity: 1,
    total_amount: 10,
    created_at: '2026-01-01T00:00:00.000Z',
  }
}

function invoice(id: string, createdAt = '2026-01-01T00:00:00.000Z'): ConsolidatedInvoiceRecord {
  return {
    id,
    invoiceNo: `INV-${id}`,
    createdAt,
    dateFrom: '2026-01-01',
    dateTo: '2026-01-31',
    bills: [bill(`bill-${id}`)],
    totalBilled: 10,
    totalPaid: 0,
    totalOutstanding: 10,
  }
}

describe('consolidated invoice soft deletion', () => {
  let store: Map<string, string>

  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
    })
    vi.stubGlobal('window', { dispatchEvent: () => true })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('hides deleted invoices while retaining the stored record', () => {
    saveConsolidatedInvoice(invoice('active', '2026-01-02T00:00:00.000Z'))
    saveConsolidatedInvoice(invoice('deleted', '2026-01-01T00:00:00.000Z'))

    const deleted = softDeleteConsolidatedInvoice('deleted')

    expect(deleted?.deletedAt).toBeTruthy()
    expect(listConsolidatedInvoices().map((record) => record.id)).toEqual(['active'])
    expect(getConsolidatedInvoice('deleted')).toBeUndefined()
    expect(listAllConsolidatedInvoices().map((record) => record.id)).toEqual(['active', 'deleted'])

    const stored = JSON.parse(store.get(STORAGE_KEY) ?? '[]') as ConsolidatedInvoiceRecord[]
    expect(stored.find((record) => record.id === 'deleted')?.deletedAt).toBe(deleted?.deletedAt)
  })

  it('keeps tombstones when another invoice is saved', () => {
    saveConsolidatedInvoice(invoice('deleted'))
    softDeleteConsolidatedInvoice('deleted')

    saveConsolidatedInvoice(invoice('replacement', '2026-01-02T00:00:00.000Z'))

    expect(listConsolidatedInvoices().map((record) => record.id)).toEqual(['replacement'])
    expect(listAllConsolidatedInvoices()).toHaveLength(2)
  })

  it('restores a soft-deleted invoice', () => {
    saveConsolidatedInvoice(invoice('deleted'))
    softDeleteConsolidatedInvoice('deleted')

    const restored = restoreConsolidatedInvoice('deleted')

    expect(restored?.deletedAt).toBeUndefined()
    expect(getConsolidatedInvoice('deleted')?.id).toBe('deleted')
    expect(listConsolidatedInvoices().map((record) => record.id)).toEqual(['deleted'])
  })

  it('reuses the invoice identity when the same generated invoice is saved twice', () => {
    const base = {
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      invoiceNo: 'INV-1',
      id: 'inv_fixed',
      createdAt: '2026-01-05T00:00:00.000Z',
    }
    saveConsolidatedInvoice(recordFromBills({ ...base, bills: [bill('a')] }))
    saveConsolidatedInvoice(recordFromBills({ ...base, bills: [bill('a'), bill('b')] }))

    const all = listAllConsolidatedInvoices()
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe('inv_fixed')
    expect(all[0].createdAt).toBe('2026-01-05T00:00:00.000Z')
    expect(all[0].bills).toHaveLength(2)
    expect(all[0].totalBilled).toBe(20)
  })
})


describe('mergeInvoiceRecords', () => {
  const serverInvoice = (overrides: Record<string, unknown> = {}) => ({
    id: 'srv-1',
    invoice_no: 'INV-9',
    client_name: 'Villa 1.2.3',
    bill_ids: ['b1', 'b2'],
    total_amount: 100,
    total_paid: 0,
    total_outstanding: 100,
    payment_status: 'ISSUED',
    created_at: '2026-01-02T00:00:00.000Z',
    ...overrides,
  })

  it('overlays the server money state on a matching local record', () => {
    const local = { ...invoice('a'), invoiceNo: 'INV-9', paymentStatus: 'ISSUED' }
    const [record] = mergeInvoiceRecords([local], [serverInvoice({ payment_status: 'PAID', total_paid: 100, total_outstanding: 0 })])

    expect(record.id).toBe('a')
    expect(record.serverId).toBe('srv-1')
    expect(record.paymentStatus).toBe('PAID')
    expect(record.totalOutstanding).toBe(0)
    expect(record.remoteOnly).toBeUndefined()
  })

  it('adds a server-only invoice once, marked remote', () => {
    const merged = mergeInvoiceRecords([], [serverInvoice(), serverInvoice()])

    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({
      remoteOnly: true,
      remoteClientName: 'Villa 1.2.3',
      serverBillIds: ['b1', 'b2'],
      totalOutstanding: 100,
    })
  })

  it('keeps the list newest first across both sources', () => {
    const local = { ...invoice('old'), createdAt: '2026-01-01T00:00:00.000Z' }
    const merged = mergeInvoiceRecords([local], [serverInvoice()])
    expect(merged.map((record) => record.invoiceNo)).toEqual(['INV-9', 'INV-old'])
  })

  it('adopts the server number when a colliding local number was renumbered', () => {
    const local = { ...invoice('local'), invoiceNo: 'INV-COLLIDE', serverId: undefined }
    const server = serverInvoice({
      id: 'srv-renumbered',
      invoice_no: 'INV-SERVER',
      bill_ids: local.bills.map((bill) => bill.id),
    })

    // The defect: the local snapshot keeps the number the browser minted, so
    // the same invoice is listed twice once the server had to renumber it.
    expect(mergeInvoiceRecords([local], [server])).toHaveLength(2)

    const synced = applyServerInvoice(local, server)
    expect(synced.invoiceNo).toBe('INV-SERVER')
    expect(synced.serverId).toBe('srv-renumbered')
    expect(synced.paymentStatus).toBe('ISSUED')

    const merged = mergeInvoiceRecords([synced], [server])
    expect(merged).toHaveLength(1)
    expect(merged[0].id).toBe('local')
    expect(merged[0].invoiceNo).toBe('INV-SERVER')
  })

  it('keeps the local number when the server accepted it', () => {
    const local = { ...invoice('local'), invoiceNo: 'INV-KEPT' }
    const synced = applyServerInvoice(local, serverInvoice({ invoice_no: 'INV-KEPT' }))
    expect(synced.invoiceNo).toBe('INV-KEPT')
  })
})
