import type { QuotationLineItem } from '../types/quotation'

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

/** Exact name + specification first, then the item's base price. */
export function lookupQuotationPrice(
  index: QuotationPriceIndex,
  name: string,
  spec?: string | null,
): number | undefined {
  const exact = index.get(lookupKey(name, spec))
  if (exact !== undefined) return exact
  return index.get(lookupKey(name, ''))
}
