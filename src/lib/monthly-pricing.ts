import type { QuotationLineItem } from '../types/quotation'
import type { MonthlyItemRow } from '../types/monthly'

/**
 * Client-side quotation pricing for the monthly grid.
 *
 * The monthly matrix endpoint resolves prices from the quotation stored by
 * bill-service, but the portal already has the selected quotation in memory.
 * Indexing it here keeps the grid priced even when the server cannot read the
 * quotation (name differences, tenancy edge cases, a decrypt failure) - the
 * displayed values are estimates either way.
 */
export type QuotationPriceIndex = Map<string, number>

function normalize(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function lookupKey(name: string, spec: string | null | undefined): string {
  return `${normalize(name)}||${normalize(spec)}`
}

/** Unit price per normalized item name + specification, base name included. */
export function quotationPriceIndex(lineItems: QuotationLineItem[]): QuotationPriceIndex {
  const index: QuotationPriceIndex = new Map()
  for (const item of lineItems) {
    const name = item.item_name
    if (!name) continue
    const base = Number(item.unit_price) || 0
    const specifications = item.specifications ?? []
    if (specifications.length > 0) {
      for (const spec of specifications) {
        const specPrice = Number(spec.unit_price) || 0
        const price = specPrice > 0 ? specPrice : base
        if (price > 0) index.set(lookupKey(name, spec.specification), price)
      }
      // A receipt without a specification can still use the base agreement price.
      if (base > 0) index.set(lookupKey(name, ''), base)
    } else if (base > 0) {
      index.set(lookupKey(name, ''), base)
    }
  }
  return index
}

/** Exact name + specification first, then the item's base price, then its
 * only variant price when the quotation has exactly one. */
export function lookupQuotationPrice(
  index: QuotationPriceIndex,
  name: string,
  spec?: string | null,
): number | undefined {
  const exact = index.get(lookupKey(name, spec))
  if (exact !== undefined) return exact
  const base = index.get(lookupKey(name, ''))
  if (base !== undefined) return base

  const prefix = `${normalize(name)}||`
  let only: number | undefined
  let matches = 0
  for (const [key, price] of index) {
    if (!key.startsWith(prefix)) continue
    matches += 1
    only = price
  }
  return matches === 1 ? only : undefined
}

/**
 * Fill matrix rows the server left unpriced from the quotation this browser
 * already holds. Rows that already carry a price are untouched.
 */
export function priceRowsFromQuotation<T extends Pick<MonthlyItemRow, 'item_name' | 'specification' | 'has_price' | 'unit_price'>>(
  rows: T[],
  lineItems: QuotationLineItem[],
): T[] {
  const index = quotationPriceIndex(lineItems)
  if (index.size === 0) return rows
  return rows.map((row) => {
    if (row.has_price) return row
    const price = lookupQuotationPrice(index, row.item_name, row.specification)
    return price ? { ...row, unit_price: price, has_price: true } : row
  })
}
