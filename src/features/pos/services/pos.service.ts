import { customersApi, itemsApi } from '../../management/api/management-api'
import { shopBillService } from '../../shop-bills/services/shop-bill.service'
import { quotationService } from '../../quotations/services/quotation.service'
import type { ShopBill, ShopBillCreate, ShopBillPayment } from '../../../types/shop-bill'
import type { Quotation } from '../../../types/quotation'
import type { PosCatalogItem, PosCustomer, PosRate } from '../types'

interface Page<T> {
  items: T[]
  total: number
}

function page<T>(data: unknown): Page<T> {
  if (Array.isArray(data)) return { items: data as T[], total: data.length }
  const object = (data ?? {}) as Partial<Page<T>>
  return {
    items: Array.isArray(object.items) ? object.items : [],
    total: typeof object.total === 'number' ? object.total : 0,
  }
}

function identity(row: Record<string, any>): string {
  return String(row.id ?? row._id ?? '')
}

export interface PosBillList {
  items: ShopBill[]
  total: number
}

export const posService = {
  async customers(search: string, limit = 25): Promise<PosCustomer[]> {
    const response = await customersApi.list(search, limit)
    return page<Record<string, any>>(response.data).items.map((row) => ({
      id: identity(row),
      name: String(row.name ?? ''),
      phone: row.phone ? String(row.phone) : undefined,
      customer_type: row.customer_type ? String(row.customer_type) : undefined,
      email: row.email ? String(row.email) : undefined,
      address: row.address ? String(row.address) : undefined,
    }))
  },

  async createCustomer(payload: Record<string, unknown>): Promise<PosCustomer> {
    const response = await customersApi.create(payload)
    const row = (response.data ?? {}) as Record<string, any>
    return {
      id: identity(row),
      name: String(row.name ?? payload.name ?? ''),
      phone: row.phone ? String(row.phone) : String(payload.phone ?? ''),
      customer_type: row.customer_type ? String(row.customer_type) : String(payload.customer_type ?? ''),
    }
  },

  async customerRates(customerId: string): Promise<PosRate[]> {
    const response = await customersApi.rates(customerId)
    const rows = Array.isArray(response.data) ? response.data : []
    return rows.map((row: Record<string, any>) => ({
      itemId: String(row.item_id ?? ''),
      rate: Number(row.rate) || 0,
    }))
  },

  async items(): Promise<PosCatalogItem[]> {
    const response = await itemsApi.list({ limit: 500 })
    const categoriesResponse = await itemsApi.categories().catch(() => ({ data: [] }))
    const categories = Array.isArray(categoriesResponse.data) ? categoriesResponse.data : []
    const categoryNames = new Map(
      categories.map((row: Record<string, any>) => [identity(row), String(row.name ?? '')]),
    )
    return page<Record<string, any>>(response.data).items.map((row) => ({
      id: identity(row),
      name: String(row.name ?? ''),
      defaultRate: Number(row.default_rate ?? row.rate ?? 0) || 0,
      unit: String(row.unit ?? 'PIECE'),
      categoryId: row.category_id ? String(row.category_id) : undefined,
      categoryName: row.category_id ? categoryNames.get(String(row.category_id)) : undefined,
    }))
  },

  async quotations(): Promise<Quotation[]> {
    return quotationService.listQuotations()
  },

  bills(params: { limit?: number } = {}): Promise<PosBillList> {
    return shopBillService.list({ limit: params.limit ?? 500 })
  },

  bill(id: string): Promise<ShopBill> {
    return shopBillService.get(id)
  },

  createBill(payload: ShopBillCreate, idempotencyKey?: string): Promise<ShopBill> {
    return shopBillService.create(payload, idempotencyKey)
  },

  updateBill(id: string, payload: Record<string, unknown>): Promise<ShopBill> {
    return shopBillService.update(id, payload)
  },

  recordPayment(id: string, payload: ShopBillPayment, idempotencyKey?: string): Promise<ShopBill> {
    return shopBillService.recordPayment(id, payload, idempotencyKey)
  },

  paymentHistory(id: string): Promise<{ items: unknown[]; total: number }> {
    return shopBillService.getPaymentHistory(id).then((data: any) => {
      const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : []
      return { items, total: Number(data?.total ?? items.length) || items.length }
    })
  },
}
