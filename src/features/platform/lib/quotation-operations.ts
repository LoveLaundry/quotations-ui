import type { Quotation } from '../../../types/quotation'
import type {
  HierarchyHotel,
  PlatformHierarchyData,
} from '../services/hierarchy.service'

/**
 * One quotation with the tenant/hotel it resolves to, flattened for the
 * platform-admin Quotations tab. A quotation can be linked to a hotel, to the
 * laundry itself, or to nothing.
 */
export interface QuotationOperationRow {
  id: string
  quotation: Quotation
  laundryId: string
  laundryName: string
  hotel?: Pick<HierarchyHotel, 'hotel_id' | 'name' | 'hotel_code'>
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
    const hotelsById = new Map(laundry.hotels.map((hotel) => [hotel.hotel_id, hotel]))
    for (const quotation of laundry.quotations ?? []) {
      const id = String(quotation.id)
      seen.add(id)
      rows.push({
        id: `${laundry.laundry_id}:${id}`,
        quotation,
        laundryId: laundry.laundry_id,
        laundryName: laundry.name,
        hotel: quotation.hotel_id ? hotelsById.get(quotation.hotel_id) : undefined,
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
      Number(Boolean(a.hotel)) - Number(Boolean(b.hotel)) ||
      a.laundryName.localeCompare(b.laundryName) ||
      (a.quotation.quotation_title || a.quotation.client_name).localeCompare(
        b.quotation.quotation_title || b.quotation.client_name,
      ),
  )
}
