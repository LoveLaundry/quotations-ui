import { customersApi, itemsApi } from '../../management/api/management-api'
import { shopBillService } from '../../shop-bills/services/shop-bill.service'
import { quotationService } from '../../quotations/services/quotation.service'
import { hotelRegistry, shopRegistry, entityId } from '../../platform/services/entity-registry.service'
import type { RegistryEntity } from '../../platform/services/entity-registry.service'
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

function isEncryptedBlob(value: unknown): boolean {
 return Boolean(
 value && typeof value === 'object' && 'ciphertext' in (value as Record<string, unknown>),
 )
}

/**
 * Defensive normalisation: if a backend ever returns an undecryptable
 * envelope ({ciphertext, nonce, is_json}) or a wrong-typed field, coerce it to
 * a safe value instead of letting React try to render an object as a child.
 */
function sanitizeBill(bill: ShopBill): ShopBill {
 const raw = bill as Record<string, any>
 const clean = { ...raw }
 for (const key of ['client_name', 'notes', 'delivery_date', 'bill_number', 'status', 'payment_status']) {
 if (isEncryptedBlob(clean[key]) || (clean[key] != null && typeof clean[key] === 'object')) {
 clean[key] = key === 'bill_number' ? '—' : ''
 }
 }
 if (!Array.isArray(clean.items)) clean.items = []
 else {
 clean.items = clean.items.map((item: any) =>
 item && typeof item === 'object' && isEncryptedBlob(item.item_name)
 ? { ...item, item_name: '' }
 : item,
 )
 }
 return clean as ShopBill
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

 async createCatalogItem(payload: Record<string, unknown>): Promise<PosCatalogItem> {
 const response = await itemsApi.create(payload)
 const row = (response.data ?? {}) as Record<string, any>
 return {
 id: identity(row),
 name: String(row.name ?? payload.name ?? ''),
 defaultRate: Number(row.default_rate ?? row.rate ?? payload.default_rate ?? 0) || 0,
 unit: String(row.unit ?? 'PIECE'),
 categoryId: row.category_id ? String(row.category_id) : undefined,
 }
 },

 async quotations(): Promise<Quotation[]> {
 return quotationService.listQuotations()
 },

 async portalEntities(): Promise<{
 hotels: Array<{ id: string; name: string }>
 shops: Array<{ id: string; name: string }>
 }> {
 const toOption = (row: RegistryEntity) => ({ id: entityId(row), name: row.name || entityId(row) })
 const [hotels, shops] = await Promise.all([
 hotelRegistry.list({ limit: 200 }).catch(() => ({ items: [] as RegistryEntity[] })),
 shopRegistry.list({ limit: 200 }).catch(() => ({ items: [] as RegistryEntity[] })),
 ])
 const hotelItems = Array.isArray((hotels as any)?.items) ? (hotels as any).items : Array.isArray(hotels) ? hotels : []
 const shopItems = Array.isArray((shops as any)?.items) ? (shops as any).items : Array.isArray(shops) ? shops : []
 return { hotels: hotelItems.map(toOption), shops: shopItems.map(toOption) }
 },

 linkQuotationHotel(quotationId: string, hotelId: string | null): Promise<Quotation> {
 return quotationService.linkHotel(quotationId, hotelId)
 },

 async linkQuotationShop(quotationId: string, shopId: string | null): Promise<Quotation> {
 // Shop linkage is a native quotation field; the PATCH endpoint merges it.
 return quotationService.updateQuotation(quotationId, { shop_id: shopId ?? undefined } as any)
 },

 bills(params: { limit?: number } = {}): Promise<PosBillList> {
 return shopBillService.list({ limit: params.limit ?? 500 }).then((data) => ({
 items: (data?.items ?? []).map(sanitizeBill),
 total: Number(data?.total ?? 0) || 0,
 }))
 },

 bill(id: string): Promise<ShopBill> {
 return shopBillService.get(id).then(sanitizeBill)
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
