import type { Quotation, QuotationLineItem, QuotationSpecification } from '../../../types/quotation'

/**
 * Deterministic quotation fixtures used by the print tests and by the manual
 * headless-Chrome PDF check. Keep them synthetic: no client data.
 */

const CREATED_AT = '2026-12-01T09:30:00+05:30'

interface ItemTemplate {
  item_name: string
  category?: string
  unit_price: number
  specifications?: QuotationSpecification[]
}

const LINEN_TEMPLATES: ItemTemplate[] = [
  { item_name: 'Bed sheet', category: 'Bed & Bath Linen', unit_price: 185.5 },
  { item_name: 'Duvet cover', category: 'Bed & Bath Linen', unit_price: 240 },
  { item_name: 'Pillowcase', category: 'Bed & Bath Linen', unit_price: 65.25 },
  { item_name: 'Bath towel', category: 'Bath Linen', unit_price: 95.75 },
  { item_name: 'Hand towel', category: 'Bath Linen', unit_price: 42.5 },
  { item_name: 'Pool towel', category: 'Bath Linen', unit_price: 110 },
  { item_name: 'Bathrobe', category: 'Bath Linen', unit_price: 320.4 },
  { item_name: 'Bath mat', category: 'Bath Linen', unit_price: 58.9 },
]

const UNIFORM_TEMPLATES: ItemTemplate[] = [
  { item_name: 'Chef coat', category: 'Staff Uniforms', unit_price: 210 },
  { item_name: 'Waiter apron', category: 'Staff Uniforms', unit_price: 85.5 },
  { item_name: 'Staff shirt', category: 'Staff Uniforms', unit_price: 120.25 },
  { item_name: 'Housekeeping uniform', category: 'Staff Uniforms', unit_price: 265 },
  { item_name: 'Kitchen trouser', category: 'Staff Uniforms', unit_price: 145.75 },
  { item_name: 'Front desk coat', category: 'Staff Uniforms', unit_price: 310.5 },
]

const GUEST_TEMPLATES: ItemTemplate[] = [
  { item_name: 'Guest dress', category: 'Guest Laundry', unit_price: 275.5 },
  { item_name: 'Saree dry clean', category: 'Guest Laundry', unit_price: 450 },
  { item_name: 'Suit jacket', category: 'Guest Laundry', unit_price: 320.25 },
  { item_name: 'Personal laundry', category: 'Guest Laundry', unit_price: 180.75 },
  { item_name: 'Evening gown', category: 'Guest Laundry', unit_price: 390 },
]

const RESTAURANT_TEMPLATES: ItemTemplate[] = [
  { item_name: 'Tablecloth', category: 'Restaurant', unit_price: 160.5 },
  { item_name: 'Table napkin', category: 'Restaurant', unit_price: 32.25 },
  { item_name: 'Table runner', category: 'Restaurant', unit_price: 72.9 },
  { item_name: 'Placemat', category: 'Restaurant', unit_price: 28.5 },
]

const OTHER_TEMPLATES: ItemTemplate[] = [
  { item_name: 'Curtain stitching', category: 'Alterations', unit_price: 195 },
  { item_name: 'Sofa cover cleaning', category: 'Upholstery', unit_price: 520 },
  { item_name: 'Carpet cleaning', category: 'Floor Care', unit_price: 640.5 },
  { item_name: 'Shoe polishing', category: 'Shoe Care', unit_price: 90 },
]

const SPECIFICATION_POOL: QuotationSpecification[][] = [
  [{ specification: 'Starch finish', unit_price: 15 }],
  [
    { specification: 'Stain treatment', unit_price: 45 },
    { specification: 'Express same-day service', unit_price: 60 },
  ],
  [{ specification: 'Heavy soil surcharge for banquet linen collected after the gala dinner service', unit_price: 85 }],
  [{ specification: 'Iron and fold', unit_price: 10 }],
]

function buildItems(templates: ItemTemplate[], count: number, startId: number): QuotationLineItem[] {
  return Array.from({ length: count }, (_, index) => {
    const template = templates[index % templates.length]
    const specifications =
      index % 3 === 0 ? SPECIFICATION_POOL[index % SPECIFICATION_POOL.length] : undefined
    return {
      id: startId + index,
      item_name: template.item_name,
      category: template.category,
      unit_price: template.unit_price,
      specifications,
    }
  })
}

/** 120 items mixing every section, with specifications on a third of them. */
export function hotelQuotationFixture(): Quotation {
  const items = [
    ...buildItems(LINEN_TEMPLATES, 48, 1),
    ...buildItems(UNIFORM_TEMPLATES, 30, 101),
    ...buildItems(GUEST_TEMPLATES, 24, 201),
    ...buildItems(RESTAURANT_TEMPLATES, 12, 301),
    ...buildItems(OTHER_TEMPLATES, 6, 401),
  ]
  return {
    id: 'HOTEL-QUOTATION-120',
    client_name: 'Grand Kingsbury Hotel',
    quotation_title: 'Monthly Linen & Laundry Price List',
    tag: 'hotel',
    hotel_id: 'hotel-1',
    hotel_code: 'GKH',
    created_at: CREATED_AT,
    line_items: items,
  }
}

/** A regular shop quotation: one table, no business sections. */
export function shopQuotationFixture(): Quotation {
  const templates: ItemTemplate[] = [
    { item_name: 'Shirt wash & press', category: 'Wash & Press', unit_price: 120 },
    { item_name: 'Trouser wash & press', category: 'Wash & Press', unit_price: 140 },
    { item_name: 'Suit dry clean', category: 'Dry Cleaning', unit_price: 450 },
    { item_name: 'Dress dry clean', category: 'Dry Cleaning', unit_price: 380.5 },
    { item_name: 'Curtain wash', category: 'Household', unit_price: 260 },
    { item_name: 'Bed sheet set', category: 'Household', unit_price: 210.25 },
    { item_name: 'Shoe polish', category: 'Shoe Care', unit_price: 90 },
    { item_name: 'Bag repair', category: 'Repairs', unit_price: 175.75 },
  ]
  return {
    id: 'SHOP-QUOTATION-8',
    client_name: 'Walk-in Customer',
    quotation_title: 'Shop Price List',
    tag: 'shop',
    shop_id: 'shop-1',
    shop_code: 'HQ',
    created_at: CREATED_AT,
    line_items: buildItems(templates, templates.length, 1),
  }
}

/** A short hotel quotation that fits on one page and exercises the two-up layout. */
export function onePageQuotationFixture(): Quotation {
  const items = [
    ...buildItems(LINEN_TEMPLATES.slice(0, 2), 2, 1),
    ...buildItems(UNIFORM_TEMPLATES.slice(0, 2), 2, 101),
  ]
  return {
    id: 'HOTEL-QUOTATION-6',
    client_name: 'Seaside Boutique Hotel',
    quotation_title: 'Weekly Linen Price List',
    tag: 'hotel',
    hotel_id: 'hotel-2',
    hotel_code: 'SBH',
    created_at: CREATED_AT,
    line_items: items,
  }
}
