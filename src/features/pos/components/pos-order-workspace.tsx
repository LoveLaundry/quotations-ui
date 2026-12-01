import { useMemo, useState, type Dispatch, type FormEvent, type Ref, type SetStateAction } from 'react'
import {
  AlertTriangle, Check, Clock, FileText, Minus, Plus, Search, Shirt, Trash2, UserPlus, Users, X,
} from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { FormMessage } from '../../../components/ui/form-message'
import type { Quotation } from '../../../types/quotation'
import type { ShopBill } from '../../../types/shop-bill'
import {
  COLLECTION_LABELS,
  PAYMENT_LABELS,
  PROCESSING_LABELS,
  PROCESSING_STATUSES,
  SERVICE_PRESETS,
  formatRs,
  lineTotal,
  keypadKey,
} from '../lib/pos'
import type {
  KeypadField,
  PosCatalogItem,
  PosCustomer,
  PosDraft,
  PosLine,
  PosRate,
  ProcessingStatus,
} from '../types'

interface PosOrderWorkspaceProps {
  draft: PosDraft
  setDraft: Dispatch<SetStateAction<PosDraft>>
  field: KeypadField
  entry: Record<string, string>
  /** Ref used to move keyboard focus to the product grid (F2). */
  productGridRef?: Ref<HTMLDivElement>
  focusField: (field: KeypadField, value: number) => void
  customerSearch: string
  setCustomerSearch: (value: string) => void
  customers: PosCustomer[]
  items: PosCatalogItem[]
  rates: PosRate[]
  quotations: Quotation[]
  bills: ShopBill[]
  canManualPrice: boolean
  catalogLoading: boolean
  onAddItem: (item: PosCatalogItem, service: string) => void
  onAddManualItem: (itemName: string, unitPrice: number, service: string) => void
  onCreateCustomer: (payload: Record<string, unknown>) => void
  creatingCustomer: boolean
  onLoadQuotation: (quotation: Quotation) => void
  onProcessingChange: (status: ProcessingStatus) => void
  onSaveWorkStatus: () => void
  workPending: boolean
}

function quantityLabel(line: PosLine, field: KeypadField, value: string | undefined): string {
  return field.lineId === line.id && field.kind === 'quantity' ? (value ?? '0') : String(line.quantity)
}

export function PosOrderWorkspace({
  draft,
  setDraft,
  field,
  entry,
  productGridRef,
  focusField,
  customerSearch,
  setCustomerSearch,
  customers,
  items,
  rates,
  quotations,
  bills,
  canManualPrice,
  catalogLoading,
  onAddItem,
  onAddManualItem,
  onCreateCustomer,
  creatingCustomer,
  onLoadQuotation,
  onProcessingChange,
  onSaveWorkStatus,
  workPending,
}: PosOrderWorkspaceProps) {
  const [activeService, setActiveService] = useState<string>('Washing')
  const [showRegister, setShowRegister] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualPrice, setManualPrice] = useState('')
  const [itemQuery, setItemQuery] = useState('')
  const [category, setCategory] = useState<string>('ALL')

  const rateMap = useMemo(() => new Map(rates.map((rate) => [rate.itemId, rate.rate])), [rates])
  const selectedCustomer = customers.find((customer) => customer.id === draft.customerId)

  const categories = useMemo(() => {
    const names = new Map<string, string>()
    items.forEach((item) => {
      const name = item.categoryName || 'Uncategorised'
      if (!names.has(name)) names.set(name, name)
    })
    return Array.from(names.values())
  }, [items])

  const visibleItems = useMemo(() => {
    const query = itemQuery.trim().toLowerCase()
    return items.filter((item) => {
      const inCategory = category === 'ALL' || (item.categoryName || '') === category
      const matches =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.id.toLowerCase().includes(query)
      return inCategory && matches
    })
  }, [items, itemQuery, category])

  const previousOrders = useMemo(() => {
    const name = draft.customerName.trim().toLowerCase()
    if (!name) return []
    return bills
      .filter((bill) => String(bill.client_name ?? '').toLowerCase() === name)
      .slice(0, 6)
  }, [bills, draft.customerName])

  const matchingQuotations = useMemo(() => {
    const name = draft.customerName.trim().toLowerCase()
    if (!name) return []
    return quotations
      .filter((quotation) => String(quotation.client_name ?? '').toLowerCase() === name)
      .slice(0, 6)
  }, [quotations, draft.customerName])

  const updateLine = (id: string, patch: Partial<PosLine>) => {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    }))
  }

  const adjustCount = (line: PosLine, key: 'completedQty' | 'readyQty' | 'collectedQty', delta: number) => {
    const next = Math.max(0, Math.min(line.quantity, Number(line[key] || 0) + delta))
    updateLine(line.id, { [key]: next })
  }

  const submitCustomer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onCreateCustomer({
      name: String(form.get('name') ?? '').trim(),
      phone: String(form.get('phone') ?? '').trim(),
      customer_type: 'INDIVIDUAL',
      billing_method: 'PER_ITEM',
      payment_terms: 'CASH_ON_DELIVERY',
    })
    setShowRegister(false)
  }

  const submitManual = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!manualName.trim()) return
    onAddManualItem(manualName.trim(), Number(manualPrice) || 0, activeService)
    setManualName('')
    setManualPrice('')
  }

  const processing = draft.meta?.processing ?? 'PENDING'
  const collection = draft.meta?.collection ?? 'NOT_COLLECTED'
  const payment = draft.meta?.payment ?? 'UNPAID'

  return (
    <section className="pos-workspace" aria-label="Order workspace">
      <div className="pos-workspace__scroll">
        <header className="pos-section-head">
          <div>
            <p className="pos-eyebrow">New order</p>
            <h1>Laundry POS</h1>
          </div>
          <label className="pos-asap-toggle">
            <input
              type="checkbox"
              checked={draft.priority === 'ASAP'}
              onChange={(event) => setDraft((current) => ({
                ...current,
                priority: event.target.checked ? 'ASAP' : 'NORMAL',
              }))}
            />
            <span>ASAP / urgent</span>
          </label>
        </header>

        {/* Customer */}
        <section className="pos-block" aria-labelledby="pos-customer-title">
          <div className="pos-block__head">
            <h2 id="pos-customer-title"><Users size={15} aria-hidden="true" /> Customer mobile</h2>
            <Button type="button" size="xs" variant="ghost" onClick={() => setShowRegister((open) => !open)}>
              <UserPlus size={14} aria-hidden="true" />
              {showRegister ? 'Close' : 'Register'}
            </Button>
          </div>

          <div className="pos-customer-search">
            <Search size={16} aria-hidden="true" />
            <input
              className="pos-input"
              value={customerSearch}
              onChange={(event) => {
                const value = event.target.value
                setCustomerSearch(value)
                setDraft((current) => current.customerId
                  ? current
                  : {
                      ...current,
                      customerName: value,
                      customerPhone: /^\d[\d\s+-]*$/.test(value) ? value : current.customerPhone,
                    })
                if (!value) {
                  setDraft((current) => ({ ...current, customerId: '', customerName: '', customerPhone: '' }))
                }
              }}
              placeholder="077 XXX XXXX or customer name"
              aria-label="Search customer by mobile number or name"
            />
          </div>

          {!selectedCustomer && customers.length > 0 ? (
            <div className="pos-customer-results" role="listbox" aria-label="Customer results">
              {customers.slice(0, 6).map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  role="option"
                  aria-selected={customer.id === draft.customerId}
                  className="pos-customer-result"
                  onClick={() => setDraft((current) => ({
                    ...current,
                    customerId: customer.id,
                    customerName: customer.name,
                    customerPhone: customer.phone ?? current.customerPhone,
                    customerType: customer.customer_type ?? current.customerType,
                  }))}
                >
                  <strong>{customer.name}</strong>
                  <span>{customer.phone || 'No mobile on file'}</span>
                  <Check size={14} aria-hidden="true" className={customer.id === draft.customerId ? 'is-visible' : ''} />
                </button>
              ))}
            </div>
          ) : null}

          {selectedCustomer ? (
            <div className="pos-selected-customer">
              <span className="pos-avatar" aria-hidden="true">{selectedCustomer.name.slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{selectedCustomer.name}</strong>
                <span>{selectedCustomer.phone || 'No mobile on file'}</span>
              </div>
              <Button
                type="button"
                size="xs"
                variant="danger-ghost"
                onClick={() => {
                  setDraft((current) => ({ ...current, customerId: '', customerName: '', customerPhone: '' }))
                  setCustomerSearch('')
                }}
              >
                Change
              </Button>
            </div>
          ) : null}

          {showRegister ? (
            <form className="pos-inline-form" onSubmit={submitCustomer}>
              <input className="pos-input" name="name" placeholder="Customer name" required aria-label="New customer name" />
              <input className="pos-input" name="phone" placeholder="Mobile number" aria-label="New customer mobile" />
              <Button type="submit" size="sm" variant="primary" loading={creatingCustomer}>Register customer</Button>
            </form>
          ) : null}

          {previousOrders.length > 0 ? (
            <div className="pos-history" aria-label="Previous orders">
              <p className="pos-mini-label">Previous orders</p>
              {previousOrders.map((bill) => (
                <div key={bill.id} className="pos-history-row">
                  <span>{bill.bill_number}</span>
                  <span>{bill.created_at ? new Date(bill.created_at).toLocaleDateString() : '—'}</span>
                  <strong>{formatRs(Number(bill.grand_total) || 0)}</strong>
                </div>
              ))}
            </div>
          ) : null}

          {matchingQuotations.length > 0 ? (
            <div className="pos-history" aria-label="Customer quotations">
              <p className="pos-mini-label">Quotation prices</p>
              {matchingQuotations.map((quotation) => (
                <button
                  key={quotation.id}
                  type="button"
                  className="pos-history-row pos-history-row--button"
                  onClick={() => onLoadQuotation(quotation)}
                >
                  <span><FileText size={13} aria-hidden="true" /> {quotation.quotation_title || `Quotation ${quotation.id}`}</span>
                  <span>{(quotation.line_items ?? []).length} items</span>
                  <strong>Load prices</strong>
                </button>
              ))}
            </div>
          ) : null}
        </section>

        {/* Services and catalogue */}
        <section className="pos-block" aria-labelledby="pos-services-title">
          <div className="pos-block__head">
            <h2 id="pos-services-title"><Shirt size={15} aria-hidden="true" /> Services / clothing</h2>
          </div>
          <div className="pos-service-grid" role="group" aria-label="Service category">
            {SERVICE_PRESETS.map((service) => (
              <button
                key={service.key}
                type="button"
                className={`pos-service ${activeService === service.key ? 'is-active' : ''}`}
                onClick={() => setActiveService(service.key)}
                aria-pressed={activeService === service.key}
              >
                <strong>{service.label}</strong>
                <span>{service.hint}</span>
              </button>
            ))}
          </div>

          <div className="pos-item-search">
            <div className="pos-item-search__row">
              <Search size={14} aria-hidden="true" />
              <input
                className="pos-input"
                value={itemQuery}
                onChange={(event) => setItemQuery(event.target.value)}
                placeholder="Search items, services or codes…"
                aria-label="Search items"
              />
              {itemQuery ? (
                <button
                  type="button"
                  className="pos-item-search__clear"
                  onClick={() => setItemQuery('')}
                  aria-label="Clear item search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {categories.length > 0 ? (
              <div className="pos-chip-row" role="group" aria-label="Filter items by category">
                <button
                  type="button"
                  className={`pos-chip pos-chip--button ${category === 'ALL' ? 'is-active' : ''}`}
                  onClick={() => setCategory('ALL')}
                  aria-pressed={category === 'ALL'}
                >
                  All
                </button>
                {categories.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={`pos-chip pos-chip--button ${category === name ? 'is-active' : ''}`}
                    onClick={() => setCategory(name)}
                    aria-pressed={category === name}
                  >
                    {name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {catalogLoading ? (
            <FormMessage tone="info" heading="CATALOG" title="Loading items from this tenant's catalogue.">
              <p>You can still add a manual item while the catalogue loads.</p>
            </FormMessage>
          ) : visibleItems.length === 0 ? (
            <FormMessage tone="warning" heading="CATALOG" title={itemQuery ? `No items match "${itemQuery}".` : 'No catalogue items are configured for this laundry.'}>
              <p>{itemQuery ? 'Try a different search term or category.' : 'Add a manual item below, or configure items in Items &amp; Categories.'}</p>
            </FormMessage>
          ) : (
            <div className="pos-item-grid" aria-label="Clothing items" ref={productGridRef} tabIndex={-1}>
              {visibleItems.map((item) => {
                const rate = rateMap.get(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="pos-item"
                    onClick={() => onAddItem(item, activeService)}
                  >
                    <strong>{item.name}</strong>
                    <span>{rate != null ? `Rate ${formatRs(rate)}` : formatRs(item.defaultRate)}</span>
                    <Plus size={14} aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          )}

          {canManualPrice ? (
            <form className="pos-inline-form pos-inline-form--manual" onSubmit={submitManual}>
              <input
                className="pos-input"
                value={manualName}
                onChange={(event) => setManualName(event.target.value)}
                placeholder="Manual item name"
                aria-label="Manual item name"
              />
              <input
                className="pos-input"
                inputMode="decimal"
                value={manualPrice}
                onChange={(event) => setManualPrice(event.target.value)}
                placeholder="Unit price"
                aria-label="Manual item unit price"
              />
              <Button type="submit" size="sm" variant="secondary">Add item</Button>
            </form>
          ) : null}
        </section>

        {/* Order lines */}
        <section className="pos-block" aria-labelledby="pos-lines-title">
          <div className="pos-block__head">
            <h2 id="pos-lines-title">Order items</h2>
            <span className="pos-count">{draft.lines.length} line{draft.lines.length === 1 ? '' : 's'}</span>
          </div>

          {draft.lines.length === 0 ? (
            <p className="pos-empty">Choose a service and an item to start the order.</p>
          ) : (
            <div className="pos-lines">
              {draft.lines.map((line, index) => (
                <div key={line.id} className="pos-line">
                  <div className="pos-line__top">
                    <span className="pos-line__index">{index + 1}</span>
                    <input
                      className="pos-input"
                      value={line.itemName}
                      onChange={(event) => updateLine(line.id, { itemName: event.target.value })}
                      aria-label={`Item name for line ${index + 1}`}
                    />
                    <select
                      className="pos-input pos-select"
                      value={line.service}
                      onChange={(event) => updateLine(line.id, { service: event.target.value })}
                      aria-label={`Service for line ${index + 1}`}
                    >
                      {SERVICE_PRESETS.map((service) => (
                        <option key={service.key} value={service.key}>{service.label}</option>
                      ))}
                      {!SERVICE_PRESETS.some((service) => service.key === line.service) && line.service ? (
                        <option value={line.service}>{line.service}</option>
                      ) : null}
                    </select>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="danger-ghost"
                      onClick={() => setDraft((current) => ({
                        ...current,
                        lines: current.lines.filter((item) => item.id !== line.id),
                      }))}
                      aria-label={`Remove line ${index + 1}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="pos-line__grid">
                    <button
                      type="button"
                      className={`pos-field-button ${field.lineId === line.id && field.kind === 'quantity' ? 'is-active' : ''}`}
                      onClick={() => focusField({ kind: 'quantity', lineId: line.id }, line.quantity)}
                    >
                      <span>Qty</span>
                      <strong>{quantityLabel(line, field, entry[keypadKey({ kind: 'quantity', lineId: line.id })])}</strong>
                    </button>
                    <button
                      type="button"
                      className={`pos-field-button ${field.lineId === line.id && field.kind === 'unitPrice' ? 'is-active' : ''}`}
                      onClick={() => focusField({ kind: 'unitPrice', lineId: line.id }, line.unitPrice)}
                    >
                      <span>Unit price</span>
                      <strong>{formatRs(line.unitPrice)}</strong>
                    </button>
                    <button
                      type="button"
                      className={`pos-field-button ${field.lineId === line.id && field.kind === 'lineDiscount' ? 'is-active' : ''}`}
                      onClick={() => focusField({ kind: 'lineDiscount', lineId: line.id }, line.discount)}
                    >
                      <span>Discount ({line.discountType === 'PERCENT' ? '%' : 'Rs'})</span>
                      <strong>{line.discount}</strong>
                    </button>
                    <div className="pos-line-total">
                      <span>Line total</span>
                      <strong>{formatRs(lineTotal(line))}</strong>
                    </div>
                  </div>

                  <div className="pos-line__work">
                    {([
                      ['completedQty', 'Completed'],
                      ['readyQty', 'Ready'],
                      ['collectedQty', 'Collected'],
                    ] as const).map(([key, label]) => (
                      <div key={key} className="pos-counter">
                        <span>{label}</span>
                        <div>
                          <button type="button" onClick={() => adjustCount(line, key, -1)} aria-label={`Decrease ${label.toLowerCase()} for ${line.itemName}`}>
                            <Minus size={12} aria-hidden="true" />
                          </button>
                          <strong>{line[key]}/{line.quantity}</strong>
                          <button type="button" onClick={() => adjustCount(line, key, 1)} aria-label={`Increase ${label.toLowerCase()} for ${line.itemName}`}>
                            <Plus size={12} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <input
                    className="pos-input pos-line__notes"
                    value={line.notes}
                    onChange={(event) => updateLine(line.id, { notes: event.target.value })}
                    placeholder="Item-level note"
                    aria-label={`Note for line ${index + 1}`}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Details and status */}
        <section className="pos-block" aria-labelledby="pos-details-title">
          <div className="pos-block__head">
            <h2 id="pos-details-title"><Clock size={15} aria-hidden="true" /> Order details</h2>
          </div>
          <div className="pos-details-grid">
            <label>
              <span>Requested completion date</span>
              <input
                type="date"
                className="pos-input"
                value={draft.requestedDate}
                onChange={(event) => setDraft((current) => ({ ...current, requestedDate: event.target.value }))}
              />
            </label>
            <label>
              <span>Time (optional)</span>
              <input
                type="time"
                className="pos-input"
                value={draft.requestedTime}
                onChange={(event) => setDraft((current) => ({ ...current, requestedTime: event.target.value }))}
              />
            </label>
          </div>
          <label className="pos-instructions">
            <span>Special instructions</span>
            <textarea
              className="pos-input"
              rows={2}
              value={draft.instructions}
              onChange={(event) => setDraft((current) => ({ ...current, instructions: event.target.value }))}
              placeholder="Fold separately, call before collection…"
            />
          </label>

          <div className="pos-status-grid" aria-label="Independent order statuses">
            <div><span>Laundry processing</span><strong>{PROCESSING_LABELS[processing]}</strong></div>
            <div><span>Customer collection</span><strong>{COLLECTION_LABELS[collection]}</strong></div>
            <div><span>Payment</span><strong>{PAYMENT_LABELS[payment]}</strong></div>
          </div>

          <div className="pos-processing-controls">
            <label>
              <span>Processing status</span>
              <select
                className="pos-input pos-select"
                value={processing}
                onChange={(event) => onProcessingChange(event.target.value as ProcessingStatus)}
                disabled={!draft.billId}
              >
                {PROCESSING_STATUSES.map((status) => (
                  <option key={status} value={status}>{PROCESSING_LABELS[status]}</option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={workPending}
              disabled={!draft.billId || workPending}
              onClick={onSaveWorkStatus}
            >
              Save work status
            </Button>
          </div>
          {!draft.billId ? (
            <p className="pos-hint"><AlertTriangle size={13} aria-hidden="true" /> Save the order before changing work status.</p>
          ) : null}
        </section>
      </div>
    </section>
  )
}
