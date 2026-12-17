import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useReactToPrint } from 'react-to-print'
import { ArrowLeft, Keyboard, Printer, RefreshCw, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../components/ui/dialog'
import { useAuth } from '../../../context/AuthContext'
import { usePersistentState } from '../../feature-pack'
import type { Quotation } from '../../../types/quotation'
import type { ShopBill, ShopBillCreate, ShopBillPayment } from '../../../types/shop-bill'
import {
 usePosBills,
 usePosCreateBill,
 usePosCreateCatalogItem,
 usePosCreateCustomer,
 usePosCustomerRates,
 usePosCustomers,
 usePosEntities,
 usePosItems,
 usePosLinkQuotationEntity,
 usePosPaymentHistory,
 usePosQuotations,
 usePosRecordPayment,
 usePosUpdateBill,
} from '../hooks/usePosData'
import {
 PROCESSING_LABELS,
 applyNumericKey,
 billOutstanding,
 billStatusFor,
 buildMeta,
 buildShopBillPayload,
 computeTotals,
 draftFromBill,
 emptyDraft,
 emptyLine,
 entryNumber,
 formatRs,
 keypadKey,
 normaliseMeta,
 parsePosNotes,
 payableAmount,
 planSettlement,
 sumLines,
 validateDraft,
 withAudit,
 type PosBillView,
} from '../lib/pos'
import type {
 KeypadField,
 PosCatalogItem,
 PosDraft,
 PosOrderMeta,
 ProcessingStatus,
} from '../types'
import { PosAttentionBoard } from '../components/pos-attention-board'
import { PosBillingPanel } from '../components/pos-billing-panel'
import { PosCollectionPanel, type CollectionSelection } from '../components/pos-collection-panel'
import { PosOrderWorkspace } from '../components/pos-order-workspace'
import { PosReceipt } from '../components/pos-receipt'
import { PosSummaryPanel } from '../components/pos-summary-panel'
import { posKeys } from '../hooks/usePosData'
import { safePosError } from '../lib/safe-pos-error'
import { normalisePosActor, resolvePosActor } from '../lib/pos-actor'
import {
  isEditableKeyboardTarget,
  isPosKeypadTarget,
  resolvePosShortcut,
} from '../lib/pos-keyboard'
import {
  posDraftStorageKey,
  posHeldCartsStorageKey,
  resolvePosOrganizationScope,
} from '../lib/pos-org-scope'

type PosTab = 'order' | 'attention' | 'collection' | 'summary'

type PosPrintSize = '60mm' | '80mm' | '100mm' | '120mm' | 'A4' | 'A3' | 'A5'

const POS_PRINT_SIZES: Array<{ key: PosPrintSize; label: string }> = [
 { key: '60mm', label: '60 mm' },
 { key: '80mm', label: '80 mm' },
 { key: '100mm', label: '100 mm' },
 { key: '120mm', label: '120 mm' },
 { key: 'A4', label: 'A4' },
 { key: 'A3', label: 'A3' },
 { key: 'A5', label: 'A5' },
]

function posPrintPageSize(size: PosPrintSize): string {
 if (size === 'A4') return 'A4'
 if (size === 'A3') return 'A3'
 if (size === 'A5') return 'A5'
 return `${size} auto`
}

function freshKey(prefix: string): string {
 return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}


/**
 * Organization scoping: the workspace is remounted whenever the signed-in
 * user's active laundry changes, and persisted draft/held-cart state lives
 * under per-organization storage keys (`lib/pos-org-scope.ts`), so one
 * organization's in-progress order can never be resumed — or saved — under
 * another.
 */
export default function PosPage() {
 const { user } = useAuth()
 const organizationScope = resolvePosOrganizationScope(user)
 return <PosPageInner key={organizationScope} />
}

function PosPageInner() {
 const { user } = useAuth()
 const actor = resolvePosActor(user)
 const organizationScope = resolvePosOrganizationScope(user)
 const queryClient = useQueryClient()

 const [draft, setDraft] = usePersistentState<PosDraft>(posDraftStorageKey(organizationScope), emptyDraft())
 const [tab, setTab] = useState<PosTab>('order')
 const [field, setField] = useState<KeypadField>({ kind: 'amountPaid' })
 const [entry, setEntry] = useState<Record<string, string>>({})
 const [errors, setErrors] = useState<string[]>([])
 const [customerSearch, setCustomerSearch] = useState('')
 // Debounce the API-facing search: typing must not fire a request per keystroke.
 const [customerQuery, setCustomerQuery] = useState('')
 useEffect(() => {
 const timer = window.setTimeout(() => setCustomerQuery(customerSearch), 250)
 return () => window.clearTimeout(timer)
 }, [customerSearch])
 const [lastSaved, setLastSaved] = useState<ShopBill | null>(null)
 const [printRequested, setPrintRequested] = useState(false)
 const [shortcutsOpen, setShortcutsOpen] = useState(false)
 const [printSize, setPrintSize] = useState<PosPrintSize>('80mm')
 const [heldCarts, setHeldCarts] = usePersistentState<PosDraft[]>(posHeldCartsStorageKey(organizationScope), [])
 const [heldOpen, setHeldOpen] = useState(false)

 const saveKeyRef = useRef<string | null>(null)
 const paymentKeyRef = useRef<string | null>(null)
 const savingRef = useRef(false)
 const payingRef = useRef(false)
 const printRef = useRef<HTMLDivElement>(null)
 const productGridRef = useRef<HTMLDivElement | null>(null)

 const { data: customers = [], isFetching: customersFetching, isError: customersError, error: customersLoadError } = usePosCustomers(customerQuery)
 const { data: items = [], isLoading: catalogLoading, isError: catalogError, error: catalogLoadError } = usePosItems()
 const { data: rates = [] } = usePosCustomerRates(draft.customerId)
 const { data: quotations = [] } = usePosQuotations()
 const { data: portalEntities } = usePosEntities()
 const entityLinkMut = usePosLinkQuotationEntity()
 const { data: billList, isLoading: billsLoading, isError: billsError, error: billsLoadError } = usePosBills()
 const { data: paymentHistoryData, isLoading: paymentHistoryLoading, isError: paymentHistoryError, error: paymentHistoryLoadError } = usePosPaymentHistory(lastSaved?.id)

 const customerMut = usePosCreateCustomer()
 const catalogItemMut = usePosCreateCatalogItem()
 const createMut = usePosCreateBill()
 const updateMut = usePosUpdateBill()
 const paymentMut = usePosRecordPayment()

 const bills = useMemo(() => billList?.items ?? [], [billList])
 const views = useMemo<PosBillView[]>(
 () => bills.map((bill) => {
 const parsed = parsePosNotes(bill.notes)
 return { bill, meta: normaliseMeta(parsed.meta) }
 }),
 [bills],
 )
 const lifetimePaid = Number(lastSaved?.paid_amount) || 0
 const totals = useMemo(() => computeTotals(draft, lifetimePaid), [draft, lifetimePaid])
 const paymentHistory = paymentHistoryData?.items ?? []

 const handlePrint = useReactToPrint({
 contentRef: printRef,
 documentTitle: `POS-${draft.billNumber ?? 'receipt'}`,
 })

 useEffect(() => {
 if (!draft.billId || bills.length === 0) return
 const found = bills.find((bill) => String(bill.id) === draft.billId)
 if (found) setLastSaved(found)
 }, [draft.billId, bills])

 useEffect(() => {
 if (!printRequested || !lastSaved) return
 const timer = window.setTimeout(() => {
 void handlePrint()
 setPrintRequested(false)
 }, 180)
 return () => window.clearTimeout(timer)
 }, [printRequested, lastSaved, handlePrint])

 const focusField = (next: KeypadField, value: number) => {
 setField(next)
 setEntry((current) => ({ ...current, [keypadKey(next)]: value ? String(value) : '' }))
 }

 const handleKey = (key: string) => {
 const keyId = keypadKey(field)
 const raw = applyNumericKey(entry[keyId] ?? '', key, field.kind !== 'quantity')
 const amount = entryNumber(raw)
 setEntry((current) => ({ ...current, [keyId]: raw }))
 setDraft((current) => {
 const needsLine = field.kind === 'quantity' || field.kind === 'unitPrice' || field.kind === 'lineDiscount'
 if (needsLine && !field.lineId) return current
 const lines = current.lines.map((line) => {
 if (line.id !== field.lineId) return line
 if (field.kind === 'quantity') {
 const quantity = Math.round(amount)
 return {
 ...line,
 quantity,
 completedQty: Math.min(line.completedQty, quantity),
 readyQty: Math.min(line.readyQty, quantity),
 collectedQty: Math.min(line.collectedQty, quantity),
 }
 }
 if (field.kind === 'unitPrice') return { ...line, unitPrice: amount }
 if (field.kind === 'lineDiscount') {
 return { ...line, discount: line.discountType === 'PERCENT' ? Math.min(100, amount) : amount }
 }
 return line
 })

 if (field.kind === 'discount') {
 return { ...current, discount: Math.min(amount, sumLines(current.lines)) }
 }
 if (field.kind === 'extraCharges') return { ...current, extraCharges: amount }
 if (field.kind === 'amountPaid') return { ...current, amountPaid: amount }
 return { ...current, lines }
 })
 }

 const setAmountPaid = (value: number) => {
 focusField({ kind: 'amountPaid' }, value)
 setDraft((current) => ({ ...current, amountPaid: value }))
 }

 const resetOrder = () => {
 setDraft(emptyDraft())
 setCustomerSearch('')
 setErrors([])
 setField({ kind: 'amountPaid' })
 setEntry({})
 setLastSaved(null)
 saveKeyRef.current = null
 paymentKeyRef.current = null
 setTab('order')
 }

 const holdCart = () => {
 if (draft.lines.length === 0) return
 setHeldCarts((current) => [...current, draft])
 setDraft(emptyDraft())
 }

 const resumeHeldCart = (index: number) => {
 const held = heldCarts[index]
 if (!held) return
 setDraft(held)
 setHeldCarts((current) => current.filter((_, i) => i !== index))
 setTab('order')
 }

 const discardHeldCart = (index: number) => {
 setHeldCarts((current) => current.filter((_, i) => i !== index))
 }

 const addItem = (item: PosCatalogItem, service: string) => {
 const rate = rates.find((entryRate) => entryRate.itemId === item.id)?.rate ?? item.defaultRate
 const line = {
 ...emptyLine(),
 itemId: item.id,
 itemName: item.name,
 service,
 category: item.categoryName ?? '',
 unitPrice: rate,
 }
 setDraft((current) => ({
 ...current,
 lines: [...current.lines, line],
 meta: current.meta?.processing === 'COMPLETED'
 ? { ...current.meta, processing: 'PENDING' }
 : current.meta,
 }))
 focusField({ kind: 'quantity', lineId: line.id }, 1)
 }

 const addManualItem = (itemName: string, unitPrice: number, service: string) => {
 const line = { ...emptyLine(), itemName, service, unitPrice }
 setDraft((current) => ({ ...current, lines: [...current.lines, line] }))
 focusField({ kind: 'unitPrice', lineId: line.id }, unitPrice)
 }

 const saveCatalogItem = (itemName: string, unitPrice: number) => {
 void catalogItemMut.mutateAsync({
 name: itemName,
 default_rate: String(unitPrice || 0),
 unit: 'PIECE',
 }).catch(() => {
 // The mutation's onError already surfaces the server message.
 })
 }

 const createCustomer = async (payload: Record<string, unknown>) => {
 try {
 const customer = await customerMut.mutateAsync(payload)
 setDraft((current) => ({
 ...current,
 customerId: customer.id,
 customerName: customer.name,
 customerPhone: customer.phone || current.customerPhone,
 customerType: customer.customer_type || current.customerType,
 }))
 setCustomerSearch(customer.name)
 } catch {
 // The mutation reports the server message through its toast handler.
 }
 }

 const linkQuotation = (quotation: Quotation | null) => {
 setDraft((current) => ({
 ...current,
 quotationId: quotation ? String(quotation.id) : undefined,
 }))
 }

 const linkQuotationEntity = (kind: 'hotel' | 'shop', entityIdValue: string) => {
 if (!draft.quotationId) return
 void entityLinkMut.mutateAsync({
 quotationId: String(draft.quotationId),
 kind,
 entityId: entityIdValue || null,
 }).catch(() => {})
 }

 const loadQuotation = (quotation: Quotation) => {
 const lines = (quotation.line_items ?? []).map((item, index) => ({
 ...emptyLine(`quote-${Date.now()}-${index}`),
 itemName: item.item_name,
 service: item.category || 'Washing',
 category: item.category || '',
 unitPrice: Number(item.unit_price) || 0,
 notes: item.notes || '',
 }))
 setDraft((current) => ({
 ...current,
 customerName: quotation.client_name,
 lines,
 quotationId: String(quotation.id),
 meta: undefined,
 }))
 setCustomerSearch(quotation.client_name)
 toast.success('Quotation prices loaded into the order')
 }

 const loadBill = (view: PosBillView) => {
 const next = draftFromBill(view.bill)
 setDraft({ ...next, amountPaid: 0, paymentMethod: 'CASH' })
 setLastSaved(view.bill)
 setCustomerSearch(view.bill.client_name || '')
 setErrors([])
 // Drop any stale keypad target/entry from the previous order so the billing
 // panel cannot keep editing a field that no longer exists.
 setField({ kind: 'amountPaid' })
 setEntry({})
 setTab('order')
 }

 const refreshAll = () => {
 void queryClient.invalidateQueries({ queryKey: posKeys.all })
 toast.message('Refreshing POS data…')
 }

 const changeProcessing = (status: ProcessingStatus) => {
 setDraft((current) => ({
 ...current,
 lines: status === 'COMPLETED'
 ? current.lines.map((line) => ({ ...line, completedQty: line.quantity }))
 : current.lines,
 meta: {
 ...(current.meta ?? buildMeta(current, lifetimePaid)),
 processing: status,
 },
 }))
 }

 const payloadFor = (state: PosDraft, action?: string, detail = '') => {
 let meta: PosOrderMeta = buildMeta(state, lifetimePaid)
 if (action) meta = withAudit(meta, actor, action, detail)
 return {
 meta,
 payload: buildShopBillPayload({ ...state, meta }, lifetimePaid),
 }
 }

 const recordPaymentFor = async (billId: string, amount: number, method: string) => {
 if (payingRef.current) throw new Error('A payment is already being recorded.')
 payingRef.current = true
 try {
 if (!paymentKeyRef.current) paymentKeyRef.current = freshKey('pos-payment')
 const payload: ShopBillPayment = {
 amount,
 payment_method: method,
 payment_date: new Date().toISOString(),
 notes: 'Recorded from the Laundry POS billing panel',
 }
 const bill = await paymentMut.mutateAsync({ id: billId, payload, key: paymentKeyRef.current })
 paymentKeyRef.current = null
 return bill
 } finally {
 payingRef.current = false
 }
 }

 const saveOrder = async (print: boolean) => {
 if (savingRef.current) return
 const validation = validateDraft(draft)
 if (validation.length) {
 setErrors(validation)
 setTab('order')
 return
 }
 savingRef.current = true
 setErrors([])
 try {
 const { meta, payload } = payloadFor(
 draft,
 draft.billId ? 'Order updated' : 'Order created',
 `${draft.lines.length} line${draft.lines.length === 1 ? '' : 's'} saved from POS`,
 )
 let bill: ShopBill
 if (draft.billId) {
 bill = await updateMut.mutateAsync({
 id: draft.billId,
 payload: { ...payload, status: billStatusFor(meta) },
 })
 saveKeyRef.current = null
 } else {
 if (!saveKeyRef.current) saveKeyRef.current = freshKey('pos-create')
 bill = await createMut.mutateAsync({
 payload: payload as unknown as ShopBillCreate,
 key: saveKeyRef.current,
 })
 saveKeyRef.current = null
 }

 let settled = bill
 // Bind the draft to the written bill before recording its payment. If the
 // payment call fails, the next Save must update this bill instead of
 // creating a second order; the tender stays entered so it can be retried.
 const plan = planSettlement(draft, bill)
 setDraft(plan.draft)
 setLastSaved(bill)
 if (plan.payment) {
 settled = await recordPaymentFor(String(bill.id), plan.payment.amount, plan.payment.method)
 }
 const next = draftFromBill(settled)
 setDraft({ ...next, amountPaid: 0, paymentMethod: draft.paymentMethod })
 setLastSaved(settled)
 if (print) setPrintRequested(true)
 } catch (error) {
 setErrors([safePosError(error, 'Could not save the order.')])
 } finally {
 savingRef.current = false
 }
 }

 const recordCurrentPayment = async () => {
 if (!draft.billId) {
 setErrors(['Save the order before recording a payment.'])
 setTab('order')
 return
 }
 if (draft.amountPaid <= 0) {
 setErrors(['Enter an amount paid on the keypad first.'])
 return
 }
 // The bill service refuses payments above the outstanding amount, and cash
 // above the balance is change. Prefer the saved bill's authoritative
 // outstanding figure; otherwise use the balance before this tender.
 const outstanding = lastSaved && String(lastSaved.id) === draft.billId
 ? billOutstanding(lastSaved)
 : computeTotals({ ...draft, amountPaid: 0 }, lifetimePaid).balance
 const amount = payableAmount(draft.amountPaid, outstanding)
 if (amount <= 0) {
 setErrors(['This order has no outstanding balance left to pay.'])
 return
 }
 setErrors([])
 try {
 const bill = await recordPaymentFor(draft.billId, amount, draft.paymentMethod)
 const next = draftFromBill(bill)
 setDraft({ ...next, amountPaid: 0, paymentMethod: draft.paymentMethod })
 setLastSaved(bill)
 } catch (error) {
 setErrors([safePosError(error, 'Could not record the payment.')])
 }
 }

 const saveWorkStatus = async () => {
 if (!draft.billId || savingRef.current) return
 savingRef.current = true
 try {
 const { meta, payload } = payloadFor(
 draft,
 'Processing status changed',
 `Laundry processing set to ${PROCESSING_LABELS[draft.meta?.processing ?? 'PENDING']}`,
 )
 const bill = await updateMut.mutateAsync({
 id: draft.billId,
 payload: { ...payload, status: billStatusFor(meta) },
 })
 setDraft({
 ...draftFromBill(bill),
 amountPaid: draft.amountPaid,
 paymentMethod: draft.paymentMethod,
 })
 setLastSaved(bill)
 } catch (error) {
 setErrors([safePosError(error, 'Could not update the work status.')])
 } finally {
 savingRef.current = false
 }
 }

 const collectItems = async (selections: CollectionSelection[]) => {
 if (!draft.billId || savingRef.current) return
 savingRef.current = true
 try {
 const event = {
 id: `collection-${Date.now()}`,
 receiptNo: `COL-${Date.now().toString().slice(-8)}`,
 at: new Date().toISOString(),
 by: normalisePosActor(actor),
 lines: selections.map((entry) => ({
 lineId: entry.lineId,
 itemName: entry.itemName,
 quantity: entry.quantity,
 })),
 }
 const lines = draft.lines.map((line) => {
 const selected = selections.find((entry) => entry.lineId === line.id)
 if (!selected) return line
 return {
 ...line,
 collectedQty: Math.min(line.quantity, line.collectedQty + selected.quantity),
 }
 })
 const collectedState = { ...draft, lines }
 let meta = buildMeta(collectedState, lifetimePaid)
 meta = { ...meta, collections: [event, ...meta.collections] }
 meta = withAudit(
 meta,
 actor,
 'Collection recorded',
 `${event.receiptNo}: ${selections.map((entry) => `${entry.itemName} × ${entry.quantity}`).join(', ')}`,
 )
 const payload = buildShopBillPayload({ ...collectedState, meta }, lifetimePaid)
 const bill = await updateMut.mutateAsync({
 id: draft.billId,
 payload: { ...payload, status: billStatusFor(meta) },
 })
 setDraft({
 ...draftFromBill(bill),
 amountPaid: draft.amountPaid,
 paymentMethod: draft.paymentMethod,
 })
 setLastSaved(bill)
 toast.success('Collection event recorded')
 } catch (error) {
 setErrors([safePosError(error, 'Could not record the collection.')])
 } finally {
 savingRef.current = false
 }
 }

 useEffect(() => {
 const onKeyDown = (event: KeyboardEvent) => {
 // 0012 keyboard access: one decision boundary (lib/pos-keyboard.ts).
 // It suppresses every POS shortcut while a modal dialog is open,
 // keeps digits/Backspace/Escape native inside text fields, and routes
 // physical keypad keys to the targeted field from any non-text focus.
 // Only a resolved action is preventDefault-ed; everything else keeps
 // its native behaviour (F2 off the order tab, Escape in a field, ...).
 const action = resolvePosShortcut(
 {
 key: event.key,
 ctrlKey: event.ctrlKey,
 metaKey: event.metaKey,
 altKey: event.altKey,
 repeat: event.repeat,
 },
 {
 modalOpen: shortcutsOpen || heldOpen,
 editableTarget: isEditableKeyboardTarget(event.target),
 insideKeypad: isPosKeypadTarget(event.target),
 tab,
 },
 )
 if (!action) return
 event.preventDefault()
 switch (action.kind) {
 case 'save':
 void saveOrder(false)
 return
 case 'focusProductGrid':
 productGridRef.current?.focus()
 return
 case 'focusAmountPaid':
 focusField({ kind: 'amountPaid' }, draft.amountPaid)
 return
 case 'holdCart':
 holdCart()
 return
 case 'clearEntry': {
 const key = keypadKey(field)
 setEntry((current) => {
 const next = { ...current }
 delete next[key]
 return next
 })
 return
 }
 case 'switchTab':
 setTab(action.tab)
 return
 case 'keypadKey':
 handleKey(action.key)
 return
 }
 }
 window.addEventListener('keydown', onKeyDown)
 return () => window.removeEventListener('keydown', onKeyDown)
 })

 useEffect(() => {
 document.getElementById('laundry-pos')?.focus()
 }, [])

 return (
 <div id="laundry-pos" className="pos-page" role="main" aria-label="Laundry POS" tabIndex={-1}>
 <header className="pos-page__top">
 <div className="pos-page__brand">
 <span className="pos-page__mark" aria-hidden="true">LL</span>
 <div>
 <strong>Laundry POS</strong>
 <span>Counter checkout · tenant-scoped</span>
 </div>
 </div>

 <nav className="pos-page__tabs" aria-label="POS sections">
 {([
 ['order', 'New order'],
 ['attention', 'Attention board'],
 ['collection', 'Collections & history'],
 ['summary', 'Summary'],
 ] as const).map(([key, label]) => (
 <button
 key={key}
 type="button"
 className={tab === key ? 'is-active' : ''}
 aria-current={tab === key ? 'page' : undefined}
 onClick={() => setTab(key)}
 >
 {label}
 </button>
 ))}
 </nav>

 <div className="pos-page__actions">
 <div
 className="pos-print-sizes flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
 role="group"
 aria-label="Receipt print size"
 >
 {POS_PRINT_SIZES.map((option) => (
 <button
 key={option.key}
 type="button"
 onClick={() => setPrintSize(option.key)}
 aria-pressed={printSize === option.key}
 className={`h-8 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
 printSize === option.key
 ? 'bg-[var(--surface-2)] text-[var(--text-primary)]'
 : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 {option.label}
 </button>
 ))}
 </div>
 <Button type="button" size="xs" variant="secondary" onClick={() => setHeldOpen(true)}>
 Hold cart{heldCarts.length > 0 ? ` (${heldCarts.length})` : ''}
 </Button>
 <Button type="button" size="xs" variant="secondary" onClick={refreshAll} title="Reload customers, items, orders and payments">
 <RefreshCw size={14} aria-hidden="true" /> Refresh
 </Button>
 <Button type="button" size="xs" variant="ghost" onClick={() => setShortcutsOpen(true)} aria-label="Open keyboard shortcuts">
 <Keyboard size={14} aria-hidden="true" /> Shortcuts
 </Button>
 <Button type="button" size="xs" variant="ghost" onClick={resetOrder}>
 <RotateCcw size={14} aria-hidden="true" /> Reset
 </Button>
 <Button
 type="button"
 size="sm"
 variant="secondary"
 disabled={!draft.billId}
 onClick={() => void handlePrint()}
 >
 <Printer size={14} aria-hidden="true" /> Print bill
 </Button>
 </div>
 </header>

 <div className="pos-page__body">
 <div className="pos-page__main">
 {tab === 'order' ? (
 <PosOrderWorkspace
 draft={draft}
 setDraft={setDraft}
 field={field}
 entry={entry}
 productGridRef={productGridRef}
 focusField={focusField}
 customerSearch={customerSearch}
 setCustomerSearch={setCustomerSearch}
 customers={customers}
 items={items}
 rates={rates}
 quotations={quotations}
 bills={bills}
 canManualPrice
 catalogLoading={catalogLoading}
 catalogError={catalogError ? safePosError(catalogLoadError, 'Could not load the catalogue.') : undefined}
 customersLoading={customersFetching}
 customersError={customersError ? safePosError(customersLoadError, 'Could not search customers.') : undefined}
 onAddItem={addItem}
 onAddManualItem={addManualItem}
 onSaveCatalogItem={saveCatalogItem}
 catalogSaving={catalogItemMut.isPending}
 onCreateCustomer={(payload) => void createCustomer(payload)}
 creatingCustomer={customerMut.isPending}
 onLoadQuotation={loadQuotation}
 onLinkQuotation={linkQuotation}
 portalEntities={portalEntities}
 linkedQuotation={quotations.find((quotation) => String(quotation.id) === String(draft.quotationId))}
 onLinkQuotationEntity={linkQuotationEntity}
 entityLinkPending={entityLinkMut.isPending}
 onProcessingChange={changeProcessing}
 onSaveWorkStatus={() => void saveWorkStatus()}
 workPending={updateMut.isPending}
 />
 ) : null}

 {tab === 'attention' ? (
 <PosAttentionBoard
 views={views}
 selectedId={draft.billId}
 loading={billsLoading}
 error={billsError ? safePosError(billsLoadError, 'Could not load saved orders.') : undefined}
 onSelect={loadBill}
 />
 ) : null}

 {tab === 'summary' ? (
 <PosSummaryPanel views={views} loading={billsLoading} error={billsError ? 'Could not load saved orders.' : null} />
 ) : null}

 {tab === 'collection' ? (
 <PosCollectionPanel
 draft={draft}
 pending={updateMut.isPending}
 paymentHistory={paymentHistory}
 paymentHistoryLoading={paymentHistoryLoading}
 paymentHistoryError={paymentHistoryError ? safePosError(paymentHistoryLoadError, 'Could not load payment history.') : undefined}
 onCollect={(selections) => void collectItems(selections)}
 />
 ) : null}
 </div>

 <PosBillingPanel
 draft={draft}
 totals={totals}
 entry={entry}
 field={field}
 errors={errors}
 savePending={createMut.isPending || updateMut.isPending}
 paymentPending={paymentMut.isPending}
 onFocusField={focusField}
 onKey={handleKey}
 onSetAmountPaid={setAmountPaid}
 onPaymentMethodChange={(method) => setDraft((current) => ({ ...current, paymentMethod: method }))}
 onSave={() => void saveOrder(false)}
 onSaveAndPrint={() => void saveOrder(true)}
 onRecordPayment={() => void recordCurrentPayment()}
 />
 </div>

 <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
 <DialogContent className="max-w-md">
 <DialogHeader className="text-left">
 <DialogTitle>Keyboard shortcuts</DialogTitle>
 <DialogDescription>Laundry POS checkout shortcuts.</DialogDescription>
 </DialogHeader>
 <div className="space-y-2 py-2">
 {[
 ['F2', 'Focus the product grid (new order)'],
 ['F4', 'Jump to the payment amount field'],
 ['Esc', 'Clear the current keypad entry'],
 ['Ctrl / ⌘ + S', 'Save order'],
 ['F8', 'Hold the current cart'],
 ['Alt + 1/2/3', 'Switch New order / Attention board / Collections'],
 ['0-9 . ⌫', 'Type into the targeted keypad field (outside text fields)'],
 ].map(([key, label]) => (
 <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3 py-2">
 <span className="text-[13px] text-[var(--text-secondary)]">{label}</span>
 <kbd className="rounded-md border border-[var(--border-2)] bg-[var(--surface-2)] px-2 py-1 font-mono text-[12px] font-semibold text-[var(--text-primary)]">
 {key}
 </kbd>
 </div>
 ))}
 </div>
 <DialogFooter className="gap-2">
 <Button type="button" size="sm" variant="secondary" onClick={() => setShortcutsOpen(false)}>
 Close
 </Button>
 </DialogFooter>
 </DialogContent>
 </Dialog>

 <Dialog open={heldOpen} onOpenChange={setHeldOpen}>
 <DialogContent className="max-w-md">
 <DialogHeader className="text-left">
 <DialogTitle>Held carts</DialogTitle>
 <DialogDescription>Resume a held order or discard it.</DialogDescription>
 </DialogHeader>
 <div className="max-h-72 space-y-2 overflow-y-auto">
 {heldCarts.length === 0 ? (
 <p role="status" aria-live="polite" className="text-[13px] text-[var(--text-muted)]">No held carts. Press Hold (F8) to park the current order.</p>
 ) : (
 heldCarts.map((held, index) => {
 const heldTotals = computeTotals(held, 0)
 return (
 <div key={index} className="rounded-lg border border-[var(--border)] p-3">
 <div className="flex items-center justify-between gap-2">
 <div className="min-w-0">
 <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{held.customerName || 'Walk-in customer'}</p>
 <p className="text-[11px] text-[var(--text-faint)]">
 {held.lines.length} line{held.lines.length === 1 ? '' : 's'} · {formatRs(heldTotals.total)}
 </p>
 </div>
 <div className="flex shrink-0 items-center gap-1">
 <Button size="xs" variant="secondary" onClick={() => { resumeHeldCart(index); setHeldOpen(false) }}>
 Resume
 </Button>
 <Button size="xs" variant="ghost" onClick={() => discardHeldCart(index)}>
 Discard
 </Button>
 </div>
 </div>
 </div>
 )
 })
 )}
 </div>
 <DialogFooter className="justify-between">
 <Button size="sm" variant="ghost" onClick={() => setHeldCarts([])} disabled={heldCarts.length === 0}>
 Clear all
 </Button>
 <Button size="sm" variant="secondary" onClick={() => setHeldOpen(false)}>
 Close
 </Button>
 </DialogFooter>
 </DialogContent>
 </Dialog>

 <style>{`@media print { @page { size: ${posPrintPageSize(printSize)}; margin: 6mm; } }`}</style>
 <div ref={printRef} className={`pos-print-root pos-print-root--${printSize}`}>
 <PosReceipt draft={draft} totals={totals} />
 </div>
 <button type="button" className="pos-back-link" onClick={() => window.history.back()}>
 <ArrowLeft size={14} aria-hidden="true" /> Back to workspace
 </button>
 </div>
 )
}
