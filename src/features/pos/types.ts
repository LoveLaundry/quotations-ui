export type PosPriority = 'NORMAL' | 'ASAP'

export type ProcessingStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'PARTIALLY_COMPLETED'
  | 'COMPLETED'

export type CollectionStatus =
  | 'NOT_COLLECTED'
  | 'PARTIALLY_COLLECTED'
  | 'FULLY_COLLECTED'

export type PaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'FULLY_PAID'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'

export type KeypadFieldKind =
  | 'quantity'
  | 'unitPrice'
  | 'lineDiscount'
  | 'discount'
  | 'extraCharges'
  | 'amountPaid'

export interface KeypadField {
  kind: KeypadFieldKind
  lineId?: string
}

export interface PosLine {
  id: string
  itemId?: string
  itemName: string
  service: string
  category: string
  quantity: number
  unitPrice: number
  discount: number
  discountType: 'FIXED' | 'PERCENT'
  notes: string
  completedQty: number
  readyQty: number
  collectedQty: number
}

export interface PosCollectionEvent {
  id: string
  receiptNo: string
  at: string
  by: string
  lines: Array<{ lineId: string; itemName: string; quantity: number }>
}

export interface PosAuditEntry {
  id: string
  at: string
  actor: string
  action: string
  detail: string
}

/**
 * Operational state that has no native columns on the legacy shop-bill schema.
 * It is persisted inside the bill's `notes` field so every status change still
 * goes through the real, tenant-scoped bill API and keeps its note history.
 */
export interface PosOrderMeta {
  version: 1
  customerId?: string
  customerPhone?: string
  customerType?: string
  priority: PosPriority
  requestedDate?: string
  requestedTime?: string
  processing: ProcessingStatus
  collection: CollectionStatus
  payment: PaymentStatus
  lines: PosLine[]
  collections: PosCollectionEvent[]
  audit: PosAuditEntry[]
}

export interface PosDraft {
  customerId: string
  customerName: string
  customerPhone: string
  customerType: string
  lines: PosLine[]
  discount: number
  extraCharges: number
  /** Amount about to be tendered in this checkout action (not lifetime paid). */
  amountPaid: number
  paymentMethod: string
  priority: PosPriority
  requestedDate: string
  requestedTime: string
  instructions: string
  billId?: string
  billNumber?: string
  quotationId?: string
  meta?: PosOrderMeta
}

export interface PosCustomer {
  id: string
  name: string
  phone?: string
  customer_type?: string
  email?: string
  address?: string
}

export interface PosCatalogItem {
  id: string
  name: string
  defaultRate: number
  unit: string
  categoryId?: string
  categoryName?: string
}

export interface PosRate {
  itemId: string
  rate: number
}

export interface PosTotals {
  subtotal: number
  discount: number
  extraCharges: number
  total: number
  paid: number
  balance: number
  change: number
}

export type AttentionBucket =
  | 'ASAP'
  | 'OVERDUE'
  | 'PARTIAL'
  | 'READY'
  | 'TODAY'
  | 'TOMORROW'
  | 'UPCOMING'
  | 'COMPLETED'
