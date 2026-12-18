import { describe, expect, it } from 'vitest'
import type { QuotationLineItem } from '../../../types/quotation'
import {
  MAX_TWO_UP_ROWS,
  QUOTATION_SECTION_IDS,
  QUOTATION_SECTION_KEYWORDS,
  QUOTATION_SECTION_TITLES,
  canPairSection,
  groupQuotationItems,
  hasLongSpecificationText,
  pairQuotationSections,
  sectionOfItem,
  sumItemPrices,
} from './quotation-sections'

function item(
  id: number,
  item_name: string,
  category?: string,
  unit_price = 100,
  specifications?: Array<{ specification: string; unit_price: number }>,
): QuotationLineItem {
  return { id, item_name, category, unit_price, specifications }
}

describe('sectionOfItem', () => {
  it('matches the category before the item name', () => {
    // The category is the stronger signal even when the item name belongs to
    // another section.
    expect(sectionOfItem(item(1, 'Bed sheet', 'Restaurant'))).toBe('restaurant_linen')
    expect(sectionOfItem(item(2, 'Chef coat', 'Guest Laundry'))).toBe('guest_laundry')
    // With no keyword in the category the item name decides.
    expect(sectionOfItem(item(3, 'Pillowcase', 'Miscellaneous'))).toBe('bed_bath_linen')
  })

  it('keeps linen ahead of the other sections', () => {
    // "guest" and "towel" both match, linen has priority.
    expect(sectionOfItem(item(1, 'Guest towel'))).toBe('bed_bath_linen')
    expect(sectionOfItem(item(2, 'Pool towels'))).toBe('bed_bath_linen')
    expect(sectionOfItem(item(3, 'Staff uniform with towel'))).toBe('bed_bath_linen')
    expect(sectionOfItem(item(4, 'Restaurant table towel'))).toBe('bed_bath_linen')
  })

  it('keeps uniforms ahead of guest and restaurant', () => {
    expect(sectionOfItem(item(1, 'Chef coat'))).toBe('staff_uniforms')
    expect(sectionOfItem(item(2, 'Guest apron'))).toBe('staff_uniforms')
    expect(sectionOfItem(item(3, 'Restaurant uniform'))).toBe('staff_uniforms')
  })

  it('keeps guest laundry ahead of restaurant linen', () => {
    expect(sectionOfItem(item(1, 'Guest dress'))).toBe('guest_laundry')
    expect(sectionOfItem(item(2, 'Restaurant guest napkin'))).toBe('guest_laundry')
  })

  it('matches case-insensitively and ignores surrounding noise', () => {
    expect(sectionOfItem(item(1, 'BED SHEET'))).toBe('bed_bath_linen')
    expect(sectionOfItem(item(2, 'Hand Towel'))).toBe('bed_bath_linen')
    expect(sectionOfItem(item(3, 'DRY CLEANING'))).toBe('guest_laundry')
    expect(sectionOfItem(item(4, 'Table Napkin', 'RESTAURANT'))).toBe('restaurant_linen')
  })

  it('falls back to other when nothing matches', () => {
    expect(sectionOfItem(item(1, 'Curtain stitching'))).toBe('other')
    expect(sectionOfItem(item(2, '', undefined))).toBe('other')
  })

  it('assigns every keyword-bearing section a title', () => {
    for (const id of QUOTATION_SECTION_IDS) {
      expect(QUOTATION_SECTION_TITLES[id]).toBeTruthy()
      expect(QUOTATION_SECTION_KEYWORDS[id]).toBeDefined()
    }
  })
})

describe('groupQuotationItems', () => {
  const items = [
    item(1, 'Bed sheet'),
    item(2, 'Chef coat'),
    item(3, 'Guest dress'),
    item(4, 'Table napkin'),
    item(5, 'Curtain stitching'),
    item(6, 'Bath towel'),
    item(7, 'Waiter apron'),
  ]

  it('returns only non-empty sections in the fixed order', () => {
    const groups = groupQuotationItems(items)
    expect(groups.map((group) => group.id)).toEqual([
      'bed_bath_linen',
      'staff_uniforms',
      'guest_laundry',
      'restaurant_linen',
      'other',
    ])
    expect(groups.map((group) => group.title)).toEqual([
      'Bed & Bath Linen',
      'Staff Uniforms',
      'Guest Laundry',
      'Restaurant Linen',
      'Other services',
    ])

    const withoutRestaurant = groupQuotationItems(items.filter((entry) => entry.id !== 4))
    expect(withoutRestaurant.map((group) => group.id)).not.toContain('restaurant_linen')
  })

  it('places every item exactly once', () => {
    const groups = groupQuotationItems(items)
    const placed = groups.flatMap((group) => group.items)

    expect(placed).toHaveLength(items.length)
    expect(new Set(placed.map((entry) => entry.id))).toEqual(new Set(items.map((entry) => entry.id)))
    for (const group of groups) {
      expect(group.itemCount).toBe(group.items.length)
      expect(group.items.every((entry) => sectionOfItem(entry) === group.id)).toBe(true)
    }
  })

  it('preserves quotation order inside a section', () => {
    const groups = groupQuotationItems([
      item(10, 'Bath towel'),
      item(11, 'Bed sheet'),
      item(12, 'Pillowcase'),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].items.map((entry) => entry.id)).toEqual([10, 11, 12])
  })

  it('computes exact subtotals in cents', () => {
    const groups = groupQuotationItems([
      item(1, 'Bed sheet', undefined, 0.1),
      item(2, 'Bath towel', undefined, 0.2),
      item(3, 'Guest dress', undefined, 125.55),
    ])
    expect(groups[0].subtotal).toBe(0.3)
    expect(groups[1].subtotal).toBe(125.55)
    expect(groups.reduce((total, group) => total + group.subtotal, 0)).toBe(125.85)
  })

  it('returns an empty list for empty input', () => {
    expect(groupQuotationItems([])).toEqual([])
  })
})

describe('sumItemPrices', () => {
  it('adds decimal prices without floating point drift', () => {
    expect(sumItemPrices([{ unit_price: 0.1 }, { unit_price: 0.2 }])).toBe(0.3)
    expect(
      sumItemPrices([{ unit_price: 19.99 }, { unit_price: 19.99 }, { unit_price: 19.99 }]),
    ).toBe(59.97)
  })

  it('ignores non-finite prices', () => {
    expect(sumItemPrices([{ unit_price: 10 }, { unit_price: Number.NaN }])).toBe(10)
  })
})

describe('two-up layout', () => {
  const short = groupQuotationItems([item(1, 'Bed sheet')])[0]
  const longSection = groupQuotationItems(
    Array.from({ length: MAX_TWO_UP_ROWS + 1 }, (_, index) => item(index + 1, 'Bed sheet')),
  )[0]
  const longSpec = groupQuotationItems([
    item(1, 'Bed sheet', undefined, 100, [
      { specification: 'x'.repeat(41), unit_price: 10 },
    ]),
  ])[0]

  it('pairs only short, compact sections', () => {
    expect(canPairSection(short)).toBe(true)
    expect(canPairSection(longSection)).toBe(false)
    expect(canPairSection(longSpec)).toBe(false)
  })

  it('detects long specification text', () => {
    expect(hasLongSpecificationText(short.items)).toBe(false)
    expect(hasLongSpecificationText(longSpec.items)).toBe(true)
  })

  it('pairs consecutive sections and falls back to full width otherwise', () => {
    const rows = pairQuotationSections([short, short, longSection, short])
    expect(rows.map((row) => row.map((group) => group.id))).toEqual([
      ['bed_bath_linen', 'bed_bath_linen'],
      ['bed_bath_linen'],
      ['bed_bath_linen'],
    ])
  })

  it('never drops a section while pairing', () => {
    const groups = groupQuotationItems([
      item(1, 'Bed sheet'),
      item(2, 'Chef coat'),
      item(3, 'Guest dress'),
    ])
    const rows = pairQuotationSections(groups)
    expect(rows.flat().map((group) => group.id)).toEqual(groups.map((group) => group.id))
  })
})
