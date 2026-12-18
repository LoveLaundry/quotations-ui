import { describe, expect, it } from 'vitest'
import type { ShopBill } from '../../../types/shop-bill'
import type { PosDraft, PosLine, PosOrderMeta } from '../types'
import {
 applyNumericKey,
 attentionBucket,
 billOutstanding,
 buildMeta,
 buildShopBillPayload,
 computeTotals,
 deriveStatuses,
 draftFromBill,
 emptyDraft,
 emptyLine,
 formatRs,
 parsePosNotes,
 payableAmount,
 planSettlement,
 serialisePosNotes,
 validateDraft,
 type PosBillView,
} from './pos'

function line(overrides: Partial<PosLine> = {}): PosLine {
 return { ...emptyLine('l1'), itemName: 'Shirt', service: 'Washing', quantity: 2, unitPrice: 350, ...overrides }
}

function draft(overrides: Partial<PosDraft> = {}): PosDraft {
 return {
 ...emptyDraft(),
 customerName: 'Customer A',
 requestedDate: '2026-12-01',
 lines: [line()],
 ...overrides,
 }
}

function meta(overrides: Partial<PosOrderMeta> = {}): PosOrderMeta {
 return { ...buildMeta(draft(), 0), ...overrides }
}

function billView(overrides: Partial<PosOrderMeta> = {}, dueDate = '2026-12-01'): PosBillView {
 const bill = {
 id: 'bill-1',
 client_name: 'Customer A',
 items: [],
 delivery_date: dueDate,
 } as unknown as ShopBill
 return { bill, meta: meta({ requestedDate: undefined, ...overrides }) }
}

function savedBill(overrides: Partial<ShopBill> = {}): ShopBill {
 return {
 id: 'bill-1',
 bill_number: 'BILL-0001',
 client_name: 'Customer A',
 items: [{
 item_name: 'Shirt · Washing',
 specification: 'Washing',
 unit_price: 350,
 quantity: 2,
 discount: 0,
 discount_type: 'FIXED',
 line_total: 700,
 }],
 total_quantity: 2,
 total_amount: 700,
 discounts: 0,
 transport_fee: 0,
 taxes: 0,
 grand_total: 700,
 status: 'PENDING',
 payment_status: 'DRAFT',
 paid_amount: 0,
 outstanding_amount: 700,
 locked: false,
 is_recurring: false,
 created_at: '2026-12-01T09:00:00.000Z',
 updated_at: '2026-12-01T09:00:00.000Z',
 ...overrides,
 }
}

/**
 * A saved bill as bill-service returns it: the POS payload, with items sorted
 * by (category, item_name) exactly like `_prepare_items` does on every write.
 */
function savedBillFromDraft(state: PosDraft): ShopBill {
 const payload = buildShopBillPayload(state, 0) as Record<string, any>
 const items = (payload.items as ShopBill['items']).slice().sort((a, b) => {
  const left = `${a.category ?? ''}\u0000${a.item_name}`
  const right = `${b.category ?? ''}\u0000${b.item_name}`
  return left < right ? -1 : left > right ? 1 : 0
 })
 return savedBill({ items, notes: String(payload.notes) })
}

describe('POS totals', () => {
 it('applies line and bill discounts before extra charges', () => {
 const totals = computeTotals(draft({
 lines: [
 line({ quantity: 2, unitPrice: 350, discount: 50, discountType: 'FIXED' }),
 line({ id: 'l2', quantity: 1, unitPrice: 200, discount: 10, discountType: 'PERCENT' }),
 ],
 discount: 100,
 extraCharges: 300,
 amountPaid: 1000,
 }))
 expect(totals.subtotal).toBe(830)
 expect(totals.discount).toBe(100)
 expect(totals.extraCharges).toBe(300)
 expect(totals.total).toBe(1030)
 expect(totals.paid).toBe(1000)
 expect(totals.balance).toBe(30)
 expect(totals.change).toBe(0)
 })

 it('shows change when payment exceeds the total', () => {
 const totals = computeTotals(draft({ amountPaid: 5000 }))
 expect(totals.total).toBe(700)
 expect(totals.change).toBe(4300)
 expect(totals.balance).toBe(0)
 })

 it('formats amounts in Sri Lankan rupees', () => {
 expect(formatRs(3500)).toBe('LKR 3,500.00')
 expect(formatRs(5255)).toBe('LKR 5,255.00')
 })
})

describe('payment amounts sent to the bill service', () => {
 it('records the tender in full while it is within the balance', () => {
 expect(payableAmount(500, 700)).toBe(500)
 expect(payableAmount(700, 700)).toBe(700)
 })

 it('treats cash handed over above the balance as change, not payment', () => {
 // The everyday counter case: a LKR 700 bill, the customer hands over 1000.
 // The bill service rejects any payment above the outstanding amount, so
 // only 700 may be recorded while 300 stays displayed as change.
 expect(payableAmount(1000, 700)).toBe(700)
 })

 it('records nothing when nothing is owed or the tender is unusable', () => {
 expect(payableAmount(1000, 0)).toBe(0)
 expect(payableAmount(0, 700)).toBe(0)
 expect(payableAmount(-50, 700)).toBe(0)
 expect(payableAmount(Number.NaN, 700)).toBe(0)
 })

 it('rounds the recorded amount to two decimal places', () => {
 expect(payableAmount(10.005, 700)).toBe(10.01)
 expect(payableAmount(699.999, 700)).toBe(700)
 })
})

describe('settling a saved bill', () => {
 it('binds the draft to the saved bill and keeps the tender for retry', () => {
 const plan = planSettlement(draft({ amountPaid: 1000 }), savedBill())
 expect(plan.draft.billId).toBe('bill-1')
 expect(plan.draft.billNumber).toBe('BILL-0001')
 expect(plan.draft.amountPaid).toBe(1000)
 expect(plan.payment).toEqual({ amount: 700, method: 'CASH' })
 })

 it('does not send a payment when the bill is already settled', () => {
 const plan = planSettlement(
 draft({ amountPaid: 500 }),
 savedBill({ paid_amount: 700, outstanding_amount: 0, payment_status: 'PAID' }),
 )
 expect(plan.payment).toBeNull()
 // The draft is still bound, so a retried save updates instead of duplicating.
 expect(plan.draft.billId).toBe('bill-1')
 })

 it('records only the remaining balance after a partial payment', () => {
 const plan = planSettlement(
 draft({ amountPaid: 900 }),
 savedBill({ paid_amount: 400, outstanding_amount: 300 }),
 )
 expect(plan.payment?.amount).toBe(300)
 })

 it('keeps the chosen payment method for the recorded payment', () => {
 const plan = planSettlement(draft({ amountPaid: 100, paymentMethod: 'CARD' }), savedBill())
 expect(plan.payment).toEqual({ amount: 100, method: 'CARD' })
 })

 it('falls back to grand_total - paid_amount when outstanding is missing', () => {
 const legacy = savedBill({ paid_amount: 250 })
 delete (legacy as Partial<ShopBill>).outstanding_amount
 expect(billOutstanding(legacy)).toBe(450)
 expect(planSettlement(draft({ amountPaid: 1000 }), legacy).payment?.amount).toBe(450)
 })
})

describe('keypad entry', () => {
 it('appends digits and double zero without losing a typed value', () => {
 expect(applyNumericKey('', '7')).toBe('7')
 expect(applyNumericKey('7', '8')).toBe('78')
 expect(applyNumericKey('78', '00')).toBe('7800')
 expect(applyNumericKey('0', '5')).toBe('5')
 })

 it('allows one decimal point and clears/backspaces', () => {
 expect(applyNumericKey('12', '.')).toBe('12.')
 expect(applyNumericKey('12.', '.')).toBe('12.')
 expect(applyNumericKey('12.5', '⌫')).toBe('12.')
 expect(applyNumericKey('12.', 'C')).toBe('')
 })

 it('refuses decimals for integer fields', () => {
 expect(applyNumericKey('2', '.', false)).toBe('2')
 })
})

describe('status dimensions', () => {
 it('keeps laundry completion separate from collection', () => {
 const statuses = deriveStatuses([line({ completedQty: 2, collectedQty: 0 })], 0, 700)
 expect(statuses).toEqual({
 processing: 'COMPLETED',
 collection: 'NOT_COLLECTED',
 payment: 'UNPAID',
 })
 })

 it('tracks partial collection and partial payment together', () => {
 const statuses = deriveStatuses([line({ completedQty: 2, collectedQty: 1 })], 300, 700)
 expect(statuses.processing).toBe('COMPLETED')
 expect(statuses.collection).toBe('PARTIALLY_COLLECTED')
 expect(statuses.payment).toBe('PARTIALLY_PAID')
 })

 it('keeps a manual in-progress marker when no quantity is completed yet', () => {
 expect(deriveStatuses([line()], 0, 700, 'IN_PROGRESS').processing).toBe('IN_PROGRESS')
 })
})

describe('persisted POS notes', () => {
 it('round-trips instructions and operational metadata', () => {
 const state = draft({ instructions: 'Call before delivery', amountPaid: 200 })
 const metaWithHistory = buildMeta(state, 200)
 const notes = serialisePosNotes(state.instructions, metaWithHistory)
 const parsed = parsePosNotes(notes)

 expect(parsed.instructions).toBe('Call before delivery')
 expect(parsed.meta?.priority).toBe('NORMAL')
 expect(parsed.meta?.lines[0].quantity).toBe(2)
 })

 it('leaves ordinary notes readable when no POS metadata exists', () => {
 expect(parsePosNotes('Customer asked for folding')).toEqual({
 instructions: 'Customer asked for folding',
 meta: null,
 })
 })

 it('tolerates malformed (non-string) note payloads without crashing', () => {
 // Regression: a non-string `notes` value used to reach String.prototype
 // indexOf and crash the /pos render with `…indexOf is not a function`.
 expect(parsePosNotes(1234 as unknown as string)).toEqual({
 instructions: '1234',
 meta: null,
 })
 expect(parsePosNotes(null)).toEqual({ instructions: '', meta: null })
 expect(serialisePosNotes('' as unknown as string, buildMeta(draft(), 0))).toContain('[[LL_POS_META]]')
 })

 it('builds a persisted bill payload with server-controlled numbering', () => {
 const payload = buildShopBillPayload(draft(), 0) as Record<string, any>
 expect(payload.client_name).toBe('Customer A')
 expect(payload.items[0].item_name).toBe('Shirt · Washing')
 expect(payload.items[0].quantity).toBe(2)
 expect(payload).not.toHaveProperty('bill_number')
 expect(payload.transport_fee).toBe(0)
 expect(String(payload.notes)).toContain('[[LL_POS_META]]')
 })
})

describe('reopening a saved bill', () => {
 it('pairs saved meta by identity when the bill service reorders items', () => {
  const state = draft({
   lines: [
    line({ id: 'line-shirt', itemName: 'Shirt', service: 'Washing', category: 'Zeta', quantity: 2, unitPrice: 350, notes: 'starch light', completedQty: 1 }),
    line({ id: 'line-trouser', itemName: 'Trouser', service: 'Pressing', category: 'Alpha', quantity: 1, unitPrice: 200, notes: 'crease sharp' }),
    line({ id: 'line-coat', itemName: 'Coat', service: 'Dry Cleaning', category: 'Middle', quantity: 1, unitPrice: 900, notes: 'button missing' }),
   ],
  })
  const bill = savedBillFromDraft(state)
  // The server sorted by category, so the saved order differs from the draft.
  expect(bill.items.map((item) => item.item_name)).toEqual([
   'Trouser · Pressing',
   'Coat · Dry Cleaning',
   'Shirt · Washing',
  ])

  const reopened = draftFromBill(bill)
  expect(reopened.lines.map((entry) => entry.id)).toEqual(['line-trouser', 'line-coat', 'line-shirt'])
  expect(reopened.lines.map((entry) => entry.notes)).toEqual(['crease sharp', 'button missing', 'starch light'])
  expect(reopened.lines.map((entry) => entry.completedQty)).toEqual([0, 0, 1])
 })

 it('pairs duplicate identical items in order', () => {
  const state = draft({
   lines: [
    line({ id: 'dup-1', itemName: 'Towel', service: 'Washing', quantity: 1, unitPrice: 100, notes: 'first' }),
    line({ id: 'dup-2', itemName: 'Towel', service: 'Washing', quantity: 1, unitPrice: 100, notes: 'second' }),
   ],
  })
  const reopened = draftFromBill(savedBillFromDraft(state))
  expect(reopened.lines.map((entry) => entry.id)).toEqual(['dup-1', 'dup-2'])
  expect(reopened.lines.map((entry) => entry.notes)).toEqual(['first', 'second'])
 })

 it('uses the full identity before order for look-alike duplicates', () => {
  const state = draft({
   lines: [
    line({ id: 'two', itemName: 'Towel', service: 'Washing', quantity: 2, unitPrice: 100, notes: 'qty two' }),
    line({ id: 'one', itemName: 'Towel', service: 'Washing', quantity: 1, unitPrice: 100, notes: 'qty one' }),
   ],
  })
  const bill = savedBillFromDraft(state)
  // Simulate an aggregation that reverses two same-named lines.
  const reopened = draftFromBill({ ...bill, items: [...bill.items].reverse() })
  expect(reopened.lines.map((entry) => entry.id)).toEqual(['one', 'two'])
  expect(reopened.lines.map((entry) => entry.notes)).toEqual(['qty one', 'qty two'])
 })

 it('falls back to the item name when a saved price changed', () => {
  const state = draft({
   lines: [line({ id: 'price-line', itemName: 'Shirt', service: 'Washing', quantity: 2, unitPrice: 350, notes: 'keep note' })],
  })
  const payload = buildShopBillPayload(state, 0) as Record<string, any>
  const repriced = { ...payload.items[0], unit_price: 400 }
  const reopened = draftFromBill(savedBill({ items: [repriced], notes: String(payload.notes) }))
  expect(reopened.lines[0].id).toBe('price-line')
  expect(reopened.lines[0].notes).toBe('keep note')
 })

 it('degrades safely when bill items or meta lines are missing', () => {
  const state = draft({
   lines: [
    line({ id: 'keep-a', itemName: 'Shirt', service: 'Washing', notes: 'first note' }),
    line({ id: 'keep-b', itemName: 'Pants', service: 'Pressing', notes: 'second note' }),
   ],
  })
  const payload = buildShopBillPayload(state, 0) as Record<string, any>
  const [shirt, pants] = payload.items as ShopBill['items']

  // One item was split off into another bill: the remaining line still pairs.
  const split = draftFromBill(savedBill({ items: [pants], notes: String(payload.notes) }))
  expect(split.lines).toHaveLength(1)
  expect(split.lines[0].id).toBe('keep-b')
  expect(split.lines[0].notes).toBe('second note')

  // An extra bill item without meta keeps defaults and never steals a meta line.
  const extra = { item_name: 'Hat · Washing', specification: 'Washing', unit_price: 50, quantity: 1, discount: 0, discount_type: 'FIXED' as const, line_total: 50 }
  const withExtra = draftFromBill(savedBill({ items: [shirt, extra, pants], notes: String(payload.notes) }))
  expect(withExtra.lines.map((entry) => entry.id)).toEqual(['keep-a', 'bill-1-line-1', 'keep-b'])
  expect(withExtra.lines.map((entry) => entry.notes)).toEqual(['first note', '', 'second note'])
 })
})

describe('attention buckets', () => {
 it('puts urgent unfinished work first', () => {
 expect(attentionBucket(billView({ priority: 'ASAP' }), new Date('2026-11-30'))).toBe('ASAP')
 })

 it('marks overdue work even when the date is near', () => {
 expect(attentionBucket(billView({}, '2026-11-29T12:00:00'), new Date(2026, 10, 30))).toBe('OVERDUE')
 })

 it('separates ready work from fully collected work', () => {
 expect(attentionBucket(billView({ processing: 'COMPLETED' }), new Date('2026-11-30'))).toBe('READY')
 expect(attentionBucket(billView({ collection: 'FULLY_COLLECTED' }), new Date('2026-11-30'))).toBe('COMPLETED')
 })
})

describe('validation', () => {
 it('requires a customer, an item, and a date for normal orders', () => {
 expect(validateDraft(emptyDraft())).toEqual([
 'Search for or register a customer before saving.',
 'Add at least one clothing or service item.',
 'Choose an expected completion date, or mark the order ASAP.',
 ])
 })

 it('allows ASAP orders without a scheduled date', () => {
 expect(validateDraft(draft({ priority: 'ASAP', requestedDate: '' }))).toEqual([])
 })
})
