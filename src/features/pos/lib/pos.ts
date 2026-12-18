import type { ShopBill, ShopBillItem } from '../../../types/shop-bill'
import { roundMoney } from './money'
import type {
 AttentionBucket,
 CollectionStatus,
 KeypadField,
 PaymentStatus,
 PosCollectionEvent,
 PosDraft,
 PosLine,
 PosOrderMeta,
 PosTotals,
 ProcessingStatus,
} from '../types'
import { normalisePosActor } from './pos-actor'
import { appendPosAuditEntry, normalisePosAuditEntries } from './pos-audit'

export { POS_ACTOR_FALLBACK, normalisePosActor, resolvePosActor } from './pos-actor'
export { POS_AUDIT_LIMIT, appendPosAuditEntry, normalisePosAuditEntries, posAuditTimestampLabel } from './pos-audit'

const META_START = '[[LL_POS_META]]'
const META_END = '[[/LL_POS_META]]'

export const PROCESSING_STATUSES: ProcessingStatus[] = [
 'PENDING',
 'IN_PROGRESS',
 'PARTIALLY_COMPLETED',
 'COMPLETED',
]

export const COLLECTION_STATUSES: CollectionStatus[] = [
 'NOT_COLLECTED',
 'PARTIALLY_COLLECTED',
 'FULLY_COLLECTED',
]

export const PAYMENT_STATUSES: PaymentStatus[] = [
 'UNPAID',
 'PARTIALLY_PAID',
 'FULLY_PAID',
 'REFUNDED',
 'PARTIALLY_REFUNDED',
]

export const SERVICE_PRESETS = [
 { key: 'Washing', label: 'Washing', hint: 'Machine wash' },
 { key: 'Pressing', label: 'Pressing', hint: 'Iron only' },
 { key: 'Wash & Press', label: 'Wash & Press', hint: 'Wash + finish' },
 { key: 'Dry Cleaning', label: 'Dry Cleaning', hint: 'Solvent clean' },
] as const

export const PROCESSING_LABELS: Record<ProcessingStatus, string> = {
 PENDING: 'Pending',
 IN_PROGRESS: 'In progress',
 PARTIALLY_COMPLETED: 'Partially completed',
 COMPLETED: 'Completed',
}

export const COLLECTION_LABELS: Record<CollectionStatus, string> = {
 NOT_COLLECTED: 'Not collected',
 PARTIALLY_COLLECTED: 'Partially collected',
 FULLY_COLLECTED: 'Fully collected',
}

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
 UNPAID: 'Unpaid',
 PARTIALLY_PAID: 'Partially paid',
 FULLY_PAID: 'Fully paid',
 REFUNDED: 'Refunded',
 PARTIALLY_REFUNDED: 'Partially refunded',
}

export const ATTENTION_LABELS: Record<AttentionBucket, string> = {
 ASAP: 'ASAP',
 OVERDUE: 'Overdue',
 PARTIAL: 'Partial collection',
 READY: 'Ready for collection',
 TODAY: 'Due today',
 TOMORROW: 'Due tomorrow',
 UPCOMING: 'Upcoming',
 COMPLETED: 'Completed',
}

const moneyNumberFormatter = new Intl.NumberFormat('en-LK', {
 minimumFractionDigits: 2,
 maximumFractionDigits: 2,
})

/**
 * Canonical LKR money formatting: two decimal places, thousand separators,
 * `LKR` prefix — e.g. `LKR 5,255.00`. Single source of truth for every money
 * string in the app (POS totals, receipts, bills, dashboards).
 */
export function formatRs(value: number): string {
 const safe = Number.isFinite(value) ? roundMoney(value) : 0
 return `LKR ${moneyNumberFormatter.format(safe)}`
}

export function keypadKey(field: KeypadField): string {
 return `${field.kind}:${field.lineId ?? ''}`
}

export function emptyLine(id = `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`): PosLine {
 return {
 id,
 itemName: '',
 service: 'Washing',
 category: '',
 quantity: 1,
 unitPrice: 0,
 discount: 0,
 discountType: 'FIXED',
 notes: '',
 completedQty: 0,
 readyQty: 0,
 collectedQty: 0,
 }
}

export function emptyDraft(): PosDraft {
 return {
 customerId: '',
 customerName: '',
 customerPhone: '',
 customerType: 'INDIVIDUAL',
 lines: [],
 discount: 0,
 extraCharges: 0,
 amountPaid: 0,
 paymentMethod: 'CASH',
 priority: 'NORMAL',
 requestedDate: '',
 requestedTime: '',
 instructions: '',
 }
}

function nonNegative(value: unknown): number {
 const number = Number(value)
 return Number.isFinite(number) && number > 0 ? number : 0
}

export function lineGross(line: PosLine): number {
 return roundMoney(nonNegative(line.quantity) * nonNegative(line.unitPrice))
}

export function lineDiscountAmount(line: PosLine): number {
 const gross = lineGross(line)
 const discount = nonNegative(line.discount)
 if (!discount) return 0
 const amount = line.discountType === 'PERCENT'
 ? gross * Math.min(discount, 100) / 100
 : discount
 return roundMoney(Math.min(gross, amount))
}

export function lineTotal(line: PosLine): number {
 return Math.max(0, roundMoney(lineGross(line) - lineDiscountAmount(line)))
}

export function sumLines(lines: PosLine[]): number {
 return roundMoney(lines.reduce((sum, line) => sum + lineTotal(line), 0))
}

export function computeTotals(draft: PosDraft, lifetimePaid = 0): PosTotals {
 const subtotal = sumLines(draft.lines)
 const discount = roundMoney(Math.min(subtotal, nonNegative(draft.discount)))
 const extraCharges = roundMoney(nonNegative(draft.extraCharges))
 const total = roundMoney(Math.max(0, subtotal - discount + extraCharges))
 const paid = roundMoney(lifetimePaid + nonNegative(draft.amountPaid))
 return {
 subtotal,
 discount,
 extraCharges,
 total,
 paid,
 balance: roundMoney(Math.max(0, total - paid)),
 change: roundMoney(Math.max(0, paid - total)),
 }
}

/**
 * Amount a payment API call may record for a tender.
 *
 * The bill service refuses any payment above the bill's outstanding amount
 * (`Payment amount … exceeds outstanding …`), and cash handed over above the
 * balance is change, not payment. The recorded amount is therefore clamped to
 * what the bill still owes; the tendered amount stays in the draft so the
 * change display and the printed receipt keep showing the real cash.
 */
export function payableAmount(tendered: number, outstanding: number): number {
 return roundMoney(Math.min(nonNegative(tendered), nonNegative(outstanding)))
}

/**
 * Outstanding balance of a saved bill. `outstanding_amount` is authoritative
 * when present; older/partial payloads fall back to grand_total - paid_amount.
 */
export function billOutstanding(bill: ShopBill): number {
 const raw: unknown = bill.outstanding_amount
 if (raw !== null && raw !== undefined && raw !== '') {
 const outstanding = Number(raw)
 if (Number.isFinite(outstanding)) return nonNegative(outstanding)
 }
 return nonNegative((Number(bill.grand_total) || 0) - (Number(bill.paid_amount) || 0))
}

/**
 * Keypad entry works on strings so a half-typed value such as"0." survives.
 * Digits are appended, never parsed and re-formatted mid-entry.
 */
export function applyNumericKey(current: string, key: string, allowDecimal = true): string {
 const value = current ?? ''
 if (key === 'C' || key === 'clear') return ''
 if (key === '⌫' || key === 'backspace') return value.slice(0, -1)
 if (key === '00') {
 if (!value) return '0'
 return value.includes('.') ? `${value}00` : `${value}00`
 }
 if (key === '.') {
 if (!allowDecimal || value.includes('.')) return value
 return value ? `${value}.` : '0.'
 }
 if (/^\d$/.test(key)) {
 if (value === '0') return key
 return `${value}${key}`
 }
 return value
}

export function entryNumber(raw: string | undefined): number {
 return nonNegative(raw)
}

/**
 * Three independent dimensions. Only the dimensions whose evidence exists are
 * advanced; a manual"in progress" marker is not downgraded just because no
 * quantity has been completed yet.
 */
export function deriveStatuses(
 lines: PosLine[],
 lifetimePaid: number,
 total: number,
 currentProcessing?: ProcessingStatus,
): { processing: ProcessingStatus; collection: CollectionStatus; payment: PaymentStatus } {
 const quantity = lines.reduce((sum, line) => sum + nonNegative(line.quantity), 0)
 const completed = lines.reduce((sum, line) => sum + nonNegative(line.completedQty), 0)
 const collected = lines.reduce((sum, line) => sum + nonNegative(line.collectedQty), 0)

 let processing: ProcessingStatus = 'PENDING'
 if (quantity > 0 && completed >= quantity) processing = 'COMPLETED'
 else if (completed > 0) processing = 'PARTIALLY_COMPLETED'
 else if (currentProcessing && currentProcessing !== 'PENDING') {
 processing = currentProcessing
 }

 let collection: CollectionStatus = 'NOT_COLLECTED'
 if (quantity > 0 && collected >= quantity) collection = 'FULLY_COLLECTED'
 else if (collected > 0) collection = 'PARTIALLY_COLLECTED'

 let payment: PaymentStatus = 'UNPAID'
 if (total > 0 && lifetimePaid >= total) payment = 'FULLY_PAID'
 else if (lifetimePaid > 0) payment = 'PARTIALLY_PAID'

 return { processing, collection, payment }
}

export function serialisePosNotes(instructions: string, meta: PosOrderMeta): string {
 const human = typeof instructions === 'string' ? instructions.trim() : ''
 return `${human ? `${human}\n\n` : ''}${META_START}${JSON.stringify(meta)}${META_END}`
}

export function parsePosNotes(notes?: string | null): {
 instructions: string
 meta: PosOrderMeta | null
} {
 // Tolerate non-string payloads (API drift / legacy rows) so a malformed note
 // can never crash the POS render with `…indexOf is not a function`.
 const raw = typeof notes === 'string' ? notes : notes ? String(notes) : ''
 if (!raw) return { instructions: '', meta: null }
 const start = raw.indexOf(META_START)
 const end = start < 0 ? -1 : raw.indexOf(META_END, start + META_START.length)
 if (start < 0 || end < 0) return { instructions: raw, meta: null }

 let meta: PosOrderMeta | null = null
 try {
 const parsed = JSON.parse(raw.slice(start + META_START.length, end))
 if (parsed && parsed.version === 1) meta = normaliseMeta(parsed as Partial<PosOrderMeta>)
 } catch {
 meta = null
 }

 const instructions = `${raw.slice(0, start)}\n${raw.slice(end + META_END.length)}`.trim()
 return { instructions, meta }
}

function metaText(value: unknown): string {
 return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
}

function normaliseCollections(entries: unknown): PosCollectionEvent[] {
 if (!Array.isArray(entries)) return []
 return entries.flatMap((entry, index) => {
  if (!entry || typeof entry !== 'object') return []
  const raw = entry as Partial<PosCollectionEvent>
  return [{
   id: metaText(raw.id) || `collection-legacy-${index}`,
   receiptNo: metaText(raw.receiptNo),
   at: metaText(raw.at),
   by: normalisePosActor(raw.by),
   lines: Array.isArray(raw.lines)
    ? raw.lines.flatMap((line) => {
     if (!line || typeof line !== 'object') return []
     const item = line as PosCollectionEvent['lines'][number]
     return [{
      lineId: metaText(item.lineId),
      itemName: metaText(item.itemName),
      quantity: Number(item.quantity) || 0,
     }]
    })
    : [],
  }]
 })
}

export function normaliseMeta(meta?: Partial<PosOrderMeta> | null): PosOrderMeta {
 const lines = Array.isArray(meta?.lines) ? meta.lines : []
 return {
 version: 1,
 customerId: meta?.customerId,
 customerPhone: meta?.customerPhone,
 customerType: meta?.customerType,
 priority: meta?.priority === 'ASAP' ? 'ASAP' : 'NORMAL',
 requestedDate: meta?.requestedDate,
 requestedTime: meta?.requestedTime,
 processing: PROCESSING_STATUSES.includes(meta?.processing as ProcessingStatus)
 ? (meta?.processing as ProcessingStatus)
 : 'PENDING',
 collection: COLLECTION_STATUSES.includes(meta?.collection as CollectionStatus)
 ? (meta?.collection as CollectionStatus)
 : 'NOT_COLLECTED',
 payment: PAYMENT_STATUSES.includes(meta?.payment as PaymentStatus)
 ? (meta?.payment as PaymentStatus)
 : 'UNPAID',
 lines: lines.map((line, index) => ({
 ...emptyLine(line.id || `meta-line-${index}`),
 ...line,
 id: line.id || `meta-line-${index}`,
 })),
 collections: normaliseCollections(meta?.collections),
 audit: normalisePosAuditEntries(meta?.audit),
 }
}

export function buildMeta(draft: PosDraft, lifetimePaid = 0): PosOrderMeta {
 const totals = computeTotals(draft, 0)
 const derived = deriveStatuses(draft.lines, lifetimePaid, totals.total, draft.meta?.processing)
 const preservedPayment = draft.meta?.payment
 const payment = preservedPayment === 'REFUNDED' || preservedPayment === 'PARTIALLY_REFUNDED'
 ? preservedPayment
 : derived.payment

 return {
 version: 1,
 customerId: draft.customerId || undefined,
 customerPhone: draft.customerPhone || undefined,
 customerType: draft.customerType || undefined,
 priority: draft.priority,
 requestedDate: draft.requestedDate || undefined,
 requestedTime: draft.requestedTime || undefined,
 processing: derived.processing,
 collection: derived.collection,
 payment,
 lines: draft.lines.map((line) => ({ ...line })),
 collections: normaliseCollections(draft.meta?.collections),
 audit: normalisePosAuditEntries(draft.meta?.audit),
 }
}

export function withAudit(
 meta: PosOrderMeta,
 actor: string,
 action: string,
 detail: string,
): PosOrderMeta {
 // 0007: delegated to lib/pos-audit.ts — a blank action appends nothing
 // (the existing trail is returned normalised), entries are deduped by
 // id and the trail stays bounded to POS_AUDIT_LIMIT at every boundary.
 return { ...meta, audit: appendPosAuditEntry(meta.audit, actor, action, detail) }
}

export function buildShopBillPayload(draft: PosDraft, lifetimePaid = 0): Record<string, unknown> {
 const meta = buildMeta(draft, lifetimePaid)
 const deliveryDate = draft.requestedDate
 ? new Date(`${draft.requestedDate}T${draft.requestedTime || '09:00'}`)
 : undefined

 return {
 client_name: draft.customerName.trim(),
 quotation_id: draft.quotationId || undefined,
 items: draft.lines.map((line) => ({
 item_name: `${line.itemName}${line.service ? ` · ${line.service}` : ''}`,
 specification: line.service || undefined,
 category: line.category || undefined,
 unit_price: nonNegative(line.unitPrice),
 quantity: Math.max(1, Math.round(nonNegative(line.quantity) || 1)),
 discount: nonNegative(line.discount),
 discount_type: line.discountType,
 line_total: lineTotal(line),
 })),
 notes: serialisePosNotes(draft.instructions, meta),
 delivery_date: deliveryDate && !Number.isNaN(deliveryDate.getTime())
 ? deliveryDate.toISOString()
 : undefined,
 discounts: nonNegative(draft.discount),
 transport_fee: nonNegative(draft.extraCharges),
 taxes: 0,
 tags: ['POS', draft.priority],
 }
}

export function billStatusFor(meta: PosOrderMeta): string {
 if (meta.collection === 'FULLY_COLLECTED') return 'DELIVERED'
 if (meta.processing === 'COMPLETED') return 'READY_FOR_DELIVERY'
 if (meta.processing === 'PENDING') return 'PENDING'
 return 'PROCESSING'
}

interface PosPairKeys {
 full: string
 priced: string
 named: string
}

function pairText(value: unknown): string {
 return metaText(value).replace(/\s+/g, ' ').toLowerCase()
}

function pairMoney(value: unknown): string {
 const number = Number(value)
 return (Number.isFinite(number) ? roundMoney(number) : 0).toFixed(2)
}

function pairQuantity(value: unknown): string {
 const number = Number(value)
 return String(Number.isFinite(number) ? number : 0)
}

function pairKeySet(parts: {
 name: string
 price: string
 quantity: string
 discount: string
 discountType: string
}): PosPairKeys {
 return {
 full: [parts.name, parts.price, parts.quantity, parts.discount, parts.discountType].join('\u0000'),
 priced: [parts.name, parts.price].join('\u0000'),
 named: parts.name,
 }
}

function billItemPairKeys(item: ShopBillItem): PosPairKeys {
 return pairKeySet({
 name: pairText(item.item_name),
 price: pairMoney(item.unit_price),
 quantity: pairQuantity(item.quantity),
 discount: pairMoney(item.discount),
 discountType: item.discount_type === 'PERCENT' ? 'PERCENT' : 'FIXED',
 })
}

function metaLinePairKeys(line: PosLine): PosPairKeys {
 return pairKeySet({
 name: pairText(`${line.itemName}${line.service ? ` · ${line.service}` : ''}`),
 price: pairMoney(line.unitPrice),
 quantity: pairQuantity(line.quantity),
 discount: pairMoney(line.discount),
 discountType: line.discountType === 'PERCENT' ? 'PERCENT' : 'FIXED',
 })
}

/**
 * Pair saved per-item meta to a bill's items by identity, never by array index.
 *
 * bill-service sorts items by (category, item_name) on every create/update
 * (`_prepare_items` in shop_bill_common.py) and split/merge/reorder endpoints
 * can change the list further, so a reopened bill's order need not match the
 * submitted draft. The shop-bill item schema has no line id (only
 * item_name/specification/category/price/quantity/discount/line_total) and
 * Pydantic drops unknown fields, so an explicit client line id cannot be sent
 * or returned. Identity is therefore derived from the values both sides share,
 * strongest key first:
 *  1. name + unit price + quantity + discount + discount type
 *  2. name + unit price
 *  3. name (the bill's "Shirt · Washing" vs the meta line's name + service)
 * Duplicate keys are consumed in order, so identical items pair first-to-first
 * and a meta line is used at most once. Unmatched bill items keep their own
 * values with default meta, so partial/extra items degrade safely.
 */
function pairMetaLinesToItems(items: ShopBillItem[], metaLines: PosLine[]): Array<PosLine | undefined> {
 const paired: Array<PosLine | undefined> = items.map(() => undefined)
 if (!items.length || !metaLines.length) return paired

 const itemKeys = items.map(billItemPairKeys)
 const metaKeys = metaLines.map(metaLinePairKeys)
 const used = metaLines.map(() => false)

 const tiers: Array<keyof PosPairKeys> = ['full', 'priced', 'named']
 for (const tier of tiers) {
 for (let index = 0; index < items.length; index += 1) {
 if (paired[index]) continue
 const key = itemKeys[index][tier]
 if (!key) continue
 const match = metaKeys.findIndex((candidate, candidateIndex) => !used[candidateIndex] && candidate[tier] === key)
 if (match < 0) continue
 paired[index] = metaLines[match]
 used[match] = true
 }
 }
 return paired
}

export function draftFromBill(bill: ShopBill): PosDraft {
 const { instructions, meta } = parsePosNotes(bill.notes)
 const normalised = normaliseMeta(meta)
 const metaLines = normalised.lines
 const deliveryDate = bill.delivery_date ? String(bill.delivery_date).slice(0, 10) : ''
 const billItems = bill.items ?? []
 const pairedMeta = pairMetaLinesToItems(billItems, metaLines)

 const lines: PosLine[] = billItems.map((item, index) => {
 const stored = pairedMeta[index]
 const rawName = item.item_name || stored?.itemName || `Item ${index + 1}`
 const service = item.specification || stored?.service || ''
 const name = service && rawName.endsWith(` · ${service}`)
 ? rawName.slice(0, -(service.length + 3))
 : rawName
 return {
 ...emptyLine(stored?.id || `${bill.id}-line-${index}`),
 ...stored,
 id: stored?.id || `${bill.id}-line-${index}`,
 itemId: stored?.itemId,
 itemName: name,
 service,
 category: item.category || stored?.category || '',
 quantity: Number(item.quantity) || 1,
 unitPrice: Number(item.unit_price) || 0,
 discount: Number(item.discount) || 0,
 discountType: item.discount_type === 'PERCENT' ? 'PERCENT' : 'FIXED',
 notes: stored?.notes ?? '',
 completedQty: Number(stored?.completedQty) || 0,
 readyQty: Number(stored?.readyQty) || 0,
 collectedQty: Number(stored?.collectedQty) || 0,
 }
 })

 const derived = deriveStatuses(
 lines,
 Number(bill.paid_amount) || 0,
 Number(bill.grand_total) || sumLines(lines),
 normalised.processing,
 )
 const preservedPayment = normalised.payment
 const payment = preservedPayment === 'REFUNDED' || preservedPayment === 'PARTIALLY_REFUNDED'
 ? preservedPayment
 : derived.payment

 return {
 customerId: normalised.customerId || '',
 customerName: bill.client_name || '',
 customerPhone: normalised.customerPhone || '',
 customerType: normalised.customerType || 'INDIVIDUAL',
 lines,
 discount: Number(bill.discounts) || 0,
 extraCharges: Number(bill.transport_fee) || 0,
 amountPaid: 0,
 paymentMethod: 'CASH',
 priority: normalised.priority,
 requestedDate: normalised.requestedDate || deliveryDate,
 requestedTime: normalised.requestedTime || '',
 instructions,
 billId: String(bill.id),
 billNumber: bill.bill_number,
 quotationId: bill.quotation_id,
 meta: { ...normalised, payment },
 }
}

export interface PosSettlementPlan {
 /** Draft bound to the saved bill, still carrying any unrecorded tender. */
 draft: PosDraft
 /** Payment to record now, or null when the tender is pure change. */
 payment: { amount: number; method: string } | null
}

/**
 * What to do right after the bill itself was written but before its payment
 * is recorded.
 *
 * The draft is bound to the saved bill first, so a failed payment call is
 * retried as an update of that bill instead of creating a second order, and
 * the entered tender is kept so the retry still knows what to record. The
 * payment amount is clamped ({@link payableAmount}): a cash tender above the
 * balance is change and must not be sent to the payment endpoint.
 */
export function planSettlement(draft: PosDraft, bill: ShopBill): PosSettlementPlan {
 const amount = payableAmount(draft.amountPaid, billOutstanding(bill))
 return {
 draft: {
 ...draftFromBill(bill),
 amountPaid: nonNegative(draft.amountPaid),
 paymentMethod: draft.paymentMethod,
 },
 payment: amount > 0 ? { amount, method: draft.paymentMethod } : null,
 }
}

export interface PosBillView {
 bill: ShopBill
 meta: PosOrderMeta
}

function startOfDay(date: Date): number {
 return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function daysBetween(date: Date, now: Date): number {
 const day = 24 * 60 * 60 * 1000
 return Math.round((startOfDay(date) - startOfDay(now)) / day)
}

export function attentionBucket(view: PosBillView, now = new Date()): AttentionBucket {
 const { meta } = view
 if (meta.collection === 'FULLY_COLLECTED') return 'COMPLETED'
 if (meta.priority === 'ASAP' && meta.processing !== 'COMPLETED') return 'ASAP'

 const due = meta.requestedDate || view.bill.delivery_date
 const dueDate = due ? new Date(due) : undefined
 if (dueDate && !Number.isNaN(dueDate.getTime())) {
 const days = daysBetween(dueDate, now)
 if (days < 0) return 'OVERDUE'
 if (meta.collection === 'PARTIALLY_COLLECTED') return 'PARTIAL'
 if (meta.processing === 'COMPLETED') return 'READY'
 if (days === 0) return 'TODAY'
 if (days === 1) return 'TOMORROW'
 if (days <= 7) return 'UPCOMING'
 }

 if (meta.collection === 'PARTIALLY_COLLECTED') return 'PARTIAL'
 if (meta.processing === 'COMPLETED') return 'READY'
 return 'UPCOMING'
}

export function validateDraft(draft: PosDraft): string[] {
 const errors: string[] = []
 if (!draft.customerName.trim()) errors.push('Search for or register a customer before saving.')
 if (draft.lines.length === 0) errors.push('Add at least one clothing or service item.')
 draft.lines.forEach((line, index) => {
 if (!line.itemName.trim()) errors.push(`Line ${index + 1} needs an item name.`)
 if (!nonNegative(line.quantity)) errors.push(`Line ${index + 1} needs a quantity above zero.`)
 if (!nonNegative(line.unitPrice)) errors.push(`Line ${index + 1} needs a unit price.`)
 if (line.collectedQty > line.quantity) {
 errors.push(`Line ${index + 1} cannot have more collected than ordered items.`)
 }
 if (line.completedQty > line.quantity) {
 errors.push(`Line ${index + 1} cannot have more completed than ordered items.`)
 }
 })
 if (draft.priority === 'NORMAL' && !draft.requestedDate) {
 errors.push('Choose an expected completion date, or mark the order ASAP.')
 }
 if (draft.discount > sumLines(draft.lines)) {
 errors.push('Bill discount cannot exceed the subtotal.')
 }
 return errors
}

export function availableQty(line: PosLine): number {
 return Math.max(0, nonNegative(line.quantity) - nonNegative(line.collectedQty))
}

export function qaId(prefix: string, value: string | number): string {
 return `${prefix}-${String(value).replace(/[^a-zA-Z0-9_-]/g, '-')}`
}
