import { describe, expect, it } from 'vitest'
import { lookupQuotationPrice, priceRowsFromQuotation, quotationPriceIndex } from './monthly-pricing'
import type { QuotationLineItem } from '../types/quotation'
import type { MonthlyItemRow } from '../types/monthly'

const line = (item_name: string, unit_price: number, specifications?: QuotationLineItem['specifications']): QuotationLineItem => ({
  id: item_name,
  item_name,
  unit_price,
  specifications,
})

describe('quotation pricing index', () => {
  it('matches case and whitespace insensitively, and falls back to the base price', () => {
    const index = quotationPriceIndex([
      line('Bed Sheet', 150),
      line('Curtain', 80, [
        { specification: 'Blackout', unit_price: 120 },
        { specification: 'Sheer', unit_price: 0 },
      ]),
    ])

    expect(lookupQuotationPrice(index, 'bed   sheet', undefined)).toBe(150)
    expect(lookupQuotationPrice(index, 'Curtain', 'blackout')).toBe(120)
    // A blank specification price falls back to the line's base price.
    expect(lookupQuotationPrice(index, 'Curtain', 'Sheer')).toBe(80)
    // Unspecced receipt of a specced item uses the base price.
    expect(lookupQuotationPrice(index, 'Curtain', '')).toBe(80)
    expect(lookupQuotationPrice(index, 'Towel', '')).toBeUndefined()
  })

  it('ignores zero prices so an unpriced line never masks a missing price', () => {
    const index = quotationPriceIndex([line('Pillow Case', 0)])
    expect(index.size).toBe(0)
    expect(lookupQuotationPrice(index, 'Pillow Case', '')).toBeUndefined()
  })

  it('uses the only variant price when a receipt has no specification', () => {
    const index = quotationPriceIndex([
      line('Duvet Cover', 0, [{ specification: 'King', unit_price: 210 }]),
    ])
    expect(lookupQuotationPrice(index, 'Duvet Cover', '')).toBe(210)
  })

  it('fills unpriced matrix rows from the quotation and leaves unknown items alone', () => {
    const rows: MonthlyItemRow[] = [
      { item_name: 'Bed sheet', specification: '', category: null, unit_price: 0, has_price: false, unit: 'pcs', usage_qty: 0 },
      { item_name: 'Towel', specification: '', category: null, unit_price: 0, has_price: false, unit: 'pcs', usage_qty: 0 },
      { item_name: 'Curtain', specification: 'Blackout', category: null, unit_price: 99, has_price: true, unit: 'kg', usage_qty: 0 },
    ]
    const priced = priceRowsFromQuotation(rows, [
      line('Bed Sheet', 150),
      line('Curtain', 80, [{ specification: 'Blackout', unit_price: 120 }]),
    ])

    expect(priced[0]).toMatchObject({ has_price: true, unit_price: 150 })
    expect(priced[1]).toMatchObject({ has_price: false, unit_price: 0 })
    // Server-priced rows are never overridden.
    expect(priced[2]).toMatchObject({ has_price: true, unit_price: 99 })
  })
})
