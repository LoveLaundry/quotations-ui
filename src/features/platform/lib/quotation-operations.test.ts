import { describe, expect, it } from 'vitest'
import { buildQuotationOperationRows } from './quotation-operations'
import type { PlatformHierarchyData } from '../services/hierarchy.service'
import type { Quotation } from '../../../types/quotation'

function quotation(id: string, hotel_id?: string, prices: number[] = [100]): Quotation {
  return {
    id,
    client_name: 'Villa 1.2.3',
    quotation_title: `Contract ${id}`,
    hotel_id,
    line_items: prices.map((price, index) => ({
      id: index,
      item_name: `Item ${index}`,
      unit_price: price,
    })),
  }
}

function hierarchyWith(quotations: Quotation[], unlinked: Quotation[] = []): PlatformHierarchyData {
  return {
    platform_admin: { role: 'PLATFORM_ADMIN', status: 'ACTIVE' },
    stats: {
      total_laundries: 1,
      active_laundries: 1,
      total_hotels: 1,
      total_shops: 0,
      total_users: 0,
      total_quotations: quotations.length,
      linked_quotations: 1,
      unlinked_quotations: 1,
    },
    laundries: [
      {
        id: 'l1',
        laundry_id: 'lovelaundry',
        name: 'Love Laundry',
        status: 'ACTIVE',
        hotels: [
          {
            id: 'h1',
            hotel_id: 'hotel-1',
            name: 'Villa 1.2.3',
            status: 'ACTIVE',
            assigned_users: [],
            linked_quotations: [],
            stats: { quotations_count: 1, users_count: 0 },
          },
        ],
        shops: [],
        assigned_users: [],
        quotations,
        stats: {
          hotels_count: 1,
          shops_count: 0,
          users_count: 0,
          quotations_count: quotations.length,
          linked_quotations_count: 1,
          unlinked_quotations_count: 1,
        },
      },
    ],
    unlinked_quotations: unlinked,
  } as unknown as PlatformHierarchyData
}

describe('quotation operations rows', () => {
  it('flattens each quotation with its hotel, item counts and priced counts', () => {
    const rows = buildQuotationOperationRows(
      hierarchyWith([quotation('q1', 'hotel-1', [100, 0]), quotation('q2', undefined, [0])]),
    )

    expect(rows).toHaveLength(2)
    // Unlinked contracts sort first: they need attention.
    expect(rows[0].quotation.id).toBe('q2')
    expect(rows[0].hotel).toBeUndefined()
    expect(rows[0].pricedItemCount).toBe(0)
    expect(rows[1].hotel?.name).toBe('Villa 1.2.3')
    expect(rows[1].itemCount).toBe(2)
    expect(rows[1].pricedItemCount).toBe(1)
  })

  it('adds unlinked-bucket contracts once, without a tenant', () => {
    const shared = quotation('q1', 'hotel-1')
    const orphan = quotation('q9', undefined)
    const rows = buildQuotationOperationRows(
      hierarchyWith([shared, orphan], [orphan, quotation('q10')]),
    )

    expect(rows.map((row) => row.quotation.id).sort()).toEqual(['q1', 'q10', 'q9'])
    expect(rows.find((row) => row.quotation.id === 'q10')?.laundryName).toBe('Unassigned tenant')
  })

  it('resolves a shop link and treats it as connected', () => {
    const shopQuote = quotation('q1', undefined)
    shopQuote.shop_id = 'shop-1'
    const data = hierarchyWith([shopQuote, quotation('q2', undefined)])
    data.laundries[0].shops = [
      {
        id: 's1',
        shop_id: 'shop-1',
        name: 'Retail Shop',
        status: 'ACTIVE',
        assigned_users: [],
        linked_quotations: [],
        stats: { users_count: 0, quotations_count: 0 },
      },
    ] as unknown as PlatformHierarchyData['laundries'][number]['shops']

    const rows = buildQuotationOperationRows(data)
    expect(rows.find((row) => row.quotation.id === 'q1')?.shop?.name).toBe('Retail Shop')
    // q2 is unlinked, q1 is linked through its shop: unlinked still sorts first.
    expect(rows[0].quotation.id).toBe('q2')
  })
})
