import type { Quotation } from '../../../types/quotation'
import type {
  HierarchyHotel,
  HierarchyShop,
  PlatformHierarchyData,
} from '../services/hierarchy.service'

/**
 * One quotation with the tenant/hotel/shop it resolves to, flattened for the
 * platform-admin Quotations tab. A quotation can be linked to a hotel, a shop,
 * the laundry itself, or to nothing.
 */
export interface QuotationOperationRow {
  id: string
  quotation: Quotation
  laundryId: string
  laundryName: string
  hotel?: Pick<HierarchyHotel, 'hotel_id' | 'name' | 'hotel_code'>
  shop?: Pick<HierarchyShop, 'shop_id' | 'name' | 'shop_code'>
  itemCount: number
  pricedItemCount: number
}

function pricedItems(quotation: Quotation): number {
  return (quotation.line_items ?? []).filter(
    (item) =>
      Number(item.unit_price) > 0 ||
      (item.specifications ?? []).some((spec) => Number(spec.unit_price) > 0),
  ).length
}

export function buildQuotationOperationRows(
  data: PlatformHierarchyData | null | undefined,
): QuotationOperationRow[] {
  if (!data) return []
  const rows: QuotationOperationRow[] = []
  const seen = new Set<string>()

  for (const laundry of data.laundries ?? []) {
    const hotelsById = new Map(
      laundry.hotels.map((hotel) => [String(hotel.hotel_id).toLowerCase(), hotel]),
    )
    const shopsById = new Map(
      (laundry.shops ?? []).map((shop) => [String(shop.shop_id).toLowerCase(), shop]),
    )
    for (const quotation of laundry.quotations ?? []) {
      const id = String(quotation.id)
      seen.add(id)
      rows.push({
        id: `${laundry.laundry_id}:${id}`,
        quotation,
        laundryId: laundry.laundry_id,
        laundryName: laundry.name,
        hotel: quotation.hotel_id
          ? hotelsById.get(String(quotation.hotel_id).toLowerCase())
          : undefined,
        shop: quotation.shop_id
          ? shopsById.get(String(quotation.shop_id).toLowerCase())
          : undefined,
        itemCount: quotation.line_items?.length ?? 0,
        pricedItemCount: pricedItems(quotation),
      })
    }
  }

  // Quotations returned only in the unlinked bucket still deserve a row.
  for (const quotation of data.unlinked_quotations ?? []) {
    const id = String(quotation.id)
    if (seen.has(id)) continue
    seen.add(id)
    rows.push({
      id: `unassigned:${id}`,
      quotation,
      laundryId: '',
      laundryName: 'Unassigned tenant',
      itemCount: quotation.line_items?.length ?? 0,
      pricedItemCount: pricedItems(quotation),
    })
  }

  // Unlinked first (they need attention), then tenant, then contract name.
  return rows.sort(
    (a, b) =>
      Number(Boolean(a.quotation.hotel_id || a.quotation.shop_id)) -
        Number(Boolean(b.quotation.hotel_id || b.quotation.shop_id)) ||
      a.laundryName.localeCompare(b.laundryName) ||
      (a.quotation.quotation_title || a.quotation.client_name).localeCompare(
        b.quotation.quotation_title || b.quotation.client_name,
      ),
  )
}
