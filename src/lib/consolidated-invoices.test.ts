import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getConsolidatedInvoice,
  listAllConsolidatedInvoices,
  listConsolidatedInvoices,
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
