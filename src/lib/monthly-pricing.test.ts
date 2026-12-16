import { describe, expect, it } from 'vitest'
import { lookupQuotationPrice, quotationPriceIndex } from './monthly-pricing'
import type { QuotationLineItem } from '../types/quotation'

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
})
