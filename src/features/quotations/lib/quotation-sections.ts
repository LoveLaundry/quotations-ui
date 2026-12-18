import type { QuotationLineItem } from '../../../types/quotation'

/**
 * Business sections used to group hotel quotation line items.
 *
 * The section is derived from free-text data (`category` / `item_name`), so the
 * keyword table is intentionally a single exported constant that can be tuned
 * against real production examples without touching the renderer.
 */
export const QUOTATION_SECTION_IDS = [
  'bed_bath_linen',
  'staff_uniforms',
  'guest_laundry',
  'restaurant_linen',
  'other',
] as const

export type QuotationSectionId = (typeof QUOTATION_SECTION_IDS)[number]

export const QUOTATION_SECTION_TITLES: Record<QuotationSectionId, string> = {
  bed_bath_linen: 'Bed & Bath Linen',
  staff_uniforms: 'Staff Uniforms',
  guest_laundry: 'Guest Laundry',
  restaurant_linen: 'Restaurant Linen',
  other: 'Other services',
}

/**
 * Matching priority. Linen wins over every other section so a "Guest towel"
 * stays a towel, and pool towels are bath linen. The `other` fallback is not
 * part of the priority list.
 */
export const QUOTATION_SECTION_PRIORITY = [
  'bed_bath_linen',
  'staff_uniforms',
  'guest_laundry',
  'restaurant_linen',
] as const satisfies readonly QuotationSectionId[]

export const QUOTATION_SECTION_KEYWORDS: Record<QuotationSectionId, readonly string[]> = {
  bed_bath_linen: [
    'bed',
    'sheet',
    'duvet',
    'pillow',
    'pillowcase',
    'towel',
    'bath',
    'hand towel',
    'mat',
    'bathrobe',
    'linen',
  ],
  staff_uniforms: [
    'uniform',
    'apron',
    'chef',
    'shirt',
    'trouser',
    'pants',
    'coat',
    'staff',
  ],
  guest_laundry: [
    'guest',
    'personal',
    'suit',
    'dress',
    'jacket',
    'saree',
    'dry clean',
  ],
  restaurant_linen: [
    'restaurant',
    'table',
    'napkin',
    'tablecloth',
    'runner',
    'placemat',
  ],
  other: [],
}

/** A non-empty section produced by {@link groupQuotationItems}. */
export interface QuotationSectionGroup {
  id: QuotationSectionId
  title: string
  items: QuotationLineItem[]
  itemCount: number
  /** Sum of the item unit prices, rounded to cents so it stays exact. */
  subtotal: number
}

function matchesAnyKeyword(text: string | undefined, keywords: readonly string[]): boolean {
  if (!text) return false
  const haystack = text.toLowerCase()
  return keywords.some((keyword) => haystack.includes(keyword))
}

function sectionMatching(text: string | undefined): QuotationSectionId | undefined {
  for (const section of QUOTATION_SECTION_PRIORITY) {
    if (matchesAnyKeyword(text, QUOTATION_SECTION_KEYWORDS[section])) return section
  }
  return undefined
}

/**
 * Which section an item belongs to. The free-text `category` is the strongest
 * signal, so it is matched first; the item name is only consulted when the
 * category matches nothing. Sections are tried in
 * {@link QUOTATION_SECTION_PRIORITY} order and anything unmatched is `other`.
 */
export function sectionOfItem(
  item: Pick<QuotationLineItem, 'item_name' | 'category'>,
): QuotationSectionId {
  return sectionMatching(item.category) ?? sectionMatching(item.item_name) ?? 'other'
}

/**
 * Sum prices in cents so 0.1 + 0.2 is exactly 0.3. Every total in the printed
 * quotation goes through here, which is what keeps subtotals and the grand
 * total consistent.
 */
export function sumItemPrices(items: readonly Pick<QuotationLineItem, 'unit_price'>[]): number {
  const cents = items.reduce(
    (total, item) => total + (Number.isFinite(item.unit_price) ? Math.round(item.unit_price * 100) : 0),
    0,
  )
  return cents / 100
}

/**
 * Group items into sections in the fixed display order, dropping empty
 * sections. Quotation order is preserved inside every section.
 */
export function groupQuotationItems(
  items: readonly QuotationLineItem[],
): QuotationSectionGroup[] {
  const buckets = new Map<QuotationSectionId, QuotationLineItem[]>()

  for (const item of items) {
    const section = sectionOfItem(item)
    const bucket = buckets.get(section)
    if (bucket) bucket.push(item)
    else buckets.set(section, [item])
  }

  return QUOTATION_SECTION_IDS.filter((id) => buckets.has(id)).map((id) => {
    const sectionItems = buckets.get(id) ?? []
    return {
      id,
      title: QUOTATION_SECTION_TITLES[id],
      items: sectionItems,
      itemCount: sectionItems.length,
      subtotal: sumItemPrices(sectionItems),
    }
  })
}

/** Two sections are only placed side by side while this short. */
export const MAX_TWO_UP_ROWS = 8

/** A specification string longer than this makes a two-up column unsafe. */
export const LONG_SPECIFICATION_LENGTH = 40

export function hasLongSpecificationText(
  items: readonly QuotationLineItem[],
  maxLength = LONG_SPECIFICATION_LENGTH,
): boolean {
  return items.some((item) =>
    (item.specifications ?? []).some((spec) => spec.specification.length > maxLength),
  )
}

/** A section may share a row with its neighbour only when it is short and compact. */
export function canPairSection(group: QuotationSectionGroup): boolean {
  return group.itemCount <= MAX_TWO_UP_ROWS && !hasLongSpecificationText(group.items)
}

/**
 * Lay sections out in rows: consecutive sections share a row only when both
 * sides qualify for the two-up layout, otherwise each gets a full-width row.
 */
export function pairQuotationSections(
  groups: readonly QuotationSectionGroup[],
): QuotationSectionGroup[][] {
  const rows: QuotationSectionGroup[][] = []
  let index = 0
  while (index < groups.length) {
    const current = groups[index]
    const next = groups[index + 1]
    if (next && canPairSection(current) && canPairSection(next)) {
      rows.push([current, next])
      index += 2
    } else {
      rows.push([current])
      index += 1
    }
  }
  return rows
}
