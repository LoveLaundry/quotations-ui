import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Quotation } from '../../../types/quotation'
import { QuotationPrintTemplate } from './quotation-print-template'
import {
  groupQuotationItems,
  sumItemPrices,
} from '../lib/quotation-sections'
import {
  hotelQuotationFixture,
  onePageQuotationFixture,
  shopQuotationFixture,
} from '../lib/quotation-fixtures'

function render(quotation: Quotation): string {
  return renderToStaticMarkup(<QuotationPrintTemplate quotation={quotation} />)
}

/** Drop the inline stylesheet so assertions only look at the document markup. */
function markup(html: string): string {
  return html.slice(html.indexOf('</style>') + '</style>'.length)
}

function count(html: string, needle: RegExp): number {
  return (html.match(needle) ?? []).length
}

describe('quotation print template', () => {
  it('prints one table per non-empty section for a hotel quotation', () => {
    const quotation = hotelQuotationFixture()
    const html = markup(render(quotation))
    const groups = groupQuotationItems(quotation.line_items)

    expect(groups).toHaveLength(5)
    expect(count(html, /<table/g)).toBe(groups.length)
    expect(count(html, /<tr class="avoid-break">/g)).toBe(120)

    let previous = -1
    for (const group of groups) {
      const index = html.indexOf(group.title.replace('&', '&amp;'))
      expect(index).toBeGreaterThan(previous)
      previous = index
      expect(html).toContain(`${group.subtotal.toFixed(2)}`)
      expect(html).toContain(`${group.itemCount} ${group.itemCount === 1 ? 'item' : 'items'}`)
    }

    const grandTotal = sumItemPrices(quotation.line_items)
    expect(groups.reduce((total, group) => total + group.subtotal, 0)).toBe(grandTotal)
    expect(html).toContain(`LKR ${grandTotal.toFixed(2)}`)
  })

  it('keeps the shop quotation as one table without sections', () => {
    const html = markup(render(shopQuotationFixture()))

    expect(count(html, /<table/g)).toBe(1)
    expect(html).not.toContain('section-caption')
    expect(html).not.toContain('subtotal')
    expect(html).toContain('Shirt wash &amp; press')
  })

  it('keeps section subtotals and the grand total exact', () => {
    const quotation: Quotation = {
      id: 'q-decimals',
      client_name: 'Decimal Hotel',
      tag: 'hotel',
      line_items: [
        { id: 1, item_name: 'Bed sheet', unit_price: 0.1 },
        { id: 2, item_name: 'Bath towel', unit_price: 0.2 },
        { id: 3, item_name: 'Chef coat', unit_price: 19.99 },
      ],
    }
    const html = markup(render(quotation))
    const groups = groupQuotationItems(quotation.line_items)

    expect(groups.map((group) => group.subtotal)).toEqual([0.3, 19.99])
    expect(html).toContain('0.30')
    expect(html).toContain('19.99')
    expect(html).toContain('LKR 20.29')
    expect(
      groups.reduce((total, group) => total + group.subtotal, 0),
    ).toBe(sumItemPrices(quotation.line_items))
  })

  it('uses the two-up layout for short consecutive sections', () => {
    const html = markup(render(onePageQuotationFixture()))
    expect(count(html, /class="section-pair"/g)).toBe(1)
  })

  it('keeps a section full width when a specification is long', () => {
    const quotation: Quotation = {
      id: 'q-long-spec',
      client_name: 'Long Spec Hotel',
      tag: 'hotel',
      line_items: [
        {
          id: 1,
          item_name: 'Bed sheet',
          unit_price: 10,
          specifications: [
            { specification: 'Heavy soil surcharge for banquet linen collected after the gala dinner service', unit_price: 5 },
          ],
        },
        { id: 2, item_name: 'Chef coat', unit_price: 20 },
      ],
    }
    const html = markup(render(quotation))
    expect(html).not.toContain('class="section-pair"')
    expect(count(html, /<table/g)).toBe(2)
  })

  it('renders an empty state for a quotation without items', () => {
    const html = markup(render({
      id: 'q-empty',
      client_name: 'Empty Hotel',
      tag: 'hotel',
      line_items: [],
    }))
    expect(html).toContain('No items in this quotation')
    expect(html).toContain('LKR 0.00')
  })
})
