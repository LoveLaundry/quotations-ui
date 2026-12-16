import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, FileText, Printer, Trash2 } from 'lucide-react'
import { useQueries } from '@tanstack/react-query'
import { useReactToPrint } from 'react-to-print'
import { PageHeader } from '../../../components/ui/page-header'
import { Button } from '../../../components/ui/button'
import { ConfirmDialog } from '../../../components/ui/confirm-dialog'
import { EmptyState } from '../../../components/ui/empty-state'
import { PrintTarget } from '../../../components/ui/print-target'
import { ConsolidatedInvoiceTemplate } from '../components/consolidated-invoice-template'
import { formatDate } from '../../../lib/utils'
import {
  customersOf,
  getConsolidatedInvoice,
  saveConsolidatedInvoice,
  softDeleteConsolidatedInvoice,
  type ConsolidatedInvoiceRecord,
} from '../../../lib/consolidated-invoices'
import { billService } from '../services/bill.service'
import { billKeys } from '../hooks/useBills'

const moneyFormat = new Intl.NumberFormat('en-LK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const money = (n: number) => `LKR ${moneyFormat.format(n)}`
const quantityFormat = new Intl.NumberFormat('en-LK', { maximumFractionDigits: 2 })

function totalsOf(bills: ConsolidatedInvoiceRecord['bills']) {
  const totalBilled = bills.reduce((s, b) => s + (b.grand_total ?? b.total_amount ?? 0), 0)
  const totalPaid = bills.reduce((s, b) => s + (b.paid_amount ?? 0), 0)
  const totalOutstanding = bills.reduce(
    (s, b) => s + (b.outstanding_amount ?? (b.grand_total ?? b.total_amount ?? 0)), 0,
  )
  return { totalBilled, totalPaid, totalOutstanding }
}

export default function InvoiceDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [record, setRecord] = useState<ConsolidatedInvoiceRecord | undefined>(() => getConsolidatedInvoice(id))
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [includePaymentDetails, setIncludePaymentDetails] = useState<boolean>(() => getConsolidatedInvoice(id)?.includePaymentDetails !== false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const printRef = useRef<HTMLDivElement>(null)

  const toggleBill = (billId: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(billId)) next.delete(billId)
      else next.add(billId)
      return next
    })

  // Refresh when local storage changes (other tabs / saves) or id changes.
  useEffect(() => {
    const next = getConsolidatedInvoice(id)
    setRecord(next)
    setIncludePaymentDetails(next?.includePaymentDetails !== false)
    const refresh = () => {
      const latest = getConsolidatedInvoice(id)
      setRecord(latest)
    }
    window.addEventListener('storage', refresh)
    window.addEventListener('lovelaundry:consolidated-invoices', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('lovelaundry:consolidated-invoices', refresh)
    }
  }, [id])

  // Pull fresh bill data so approved adjustments / payments are reflected.
  const freshBills = useQueries({
    queries: (record?.bills ?? []).map((b) => ({
      queryKey: billKeys.detail(b.id),
      queryFn: () => billService.getBill(b.id),
      staleTime: 0,
      enabled: Boolean(record?.id && b.id),
    })),
  })

  const freshKey = freshBills
    .map((q) => q.data)
    .filter(Boolean)
    .map((b: any) => `${b.id}:${b.updated_at ?? ''}:${b.outstanding_amount ?? ''}:${b.grand_total ?? b.total_amount ?? ''}:${b.paid_amount ?? ''}`)
    .join('|')

  useEffect(() => {
    const current = getConsolidatedInvoice(id)
    if (!current) return
    const fetched = freshBills.map((q) => q.data).filter((b): b is NonNullable<typeof b> => Boolean(b))
    if (fetched.length === 0) return
    const byId = new Map(fetched.map((b) => [b.id, b]))
    let changed = false
    const mergedBills = current.bills.map((b) => {
      const fresh = byId.get(b.id)
      if (!fresh) return b
      // Merge fresh server values into the stored snapshot (keeps any extra
      // snapshot-only fields) so totals/lines reflect current state.
      const merged = { ...b, ...fresh }
      if (JSON.stringify(merged) !== JSON.stringify(b)) changed = true
      return merged
    })
    if (!changed) return
    const next: ConsolidatedInvoiceRecord = { ...current, bills: mergedBills, ...totalsOf(mergedBills) }
    saveConsolidatedInvoice(next)
    setRecord(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, freshKey])

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Consolidated-Invoice-${record?.invoiceNo ?? id}`,
  })

  const confirmDelete = () => {
    if (!record) return
    softDeleteConsolidatedInvoice(record.id)
    setDeleteOpen(false)
    navigate('/invoices')
  }

  if (!record) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Invoice not found"
          breadcrumb={[{ label: 'Dashboard', href: '/' }, { label: 'Invoices', href: '/invoices' }, { label: 'Not found' }]}
        />
        <EmptyState
          icon={<FileText className="size-[18px]" aria-hidden />}
          title="Invoice not found"
          description="This invoice is not stored in this browser. It may have been created on another device or the browser data was cleared."
          action={<Link to="/invoices"><Button>Back to Invoices</Button></Link>}
        />
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="print:hidden">
        <PageHeader
          backTo="/invoices"
          title={record.invoiceNo}
          subtitle={`Generated ${formatDate(record.createdAt)} · Period ${record.dateFrom || '—'} to ${record.dateTo || '—'}`}
          breadcrumb={[{ label: 'Dashboard', href: '/' }, { label: 'Invoices', href: '/invoices' }, { label: record.invoiceNo }]}
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={includePaymentDetails}
                  onChange={(e) => setIncludePaymentDetails(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border)]"
                />
                Include payment details
              </label>
              <div className="flex gap-2">
                <Button variant="danger-ghost" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4 mr-2" /> Delete
                </Button>
                <Button onClick={handlePrint}><Printer className="h-4 w-4 mr-2" /> Reprint</Button>
              </div>
            </div>
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
        {[
          ['Bills included', String(record.bills.length)],
          ['Customers', customersOf(record)],
          ['Total billed', money(record.totalBilled)],
          ['Total outstanding', money(record.totalOutstanding)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-faint)]">{label}</p>
            <p className="mt-0.5 truncate text-[15px] font-bold text-[var(--text-primary)]">{value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] print:hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] uppercase tracking-wide text-[var(--text-faint)]">
                <th className="w-9 px-2 py-3">
                  <span className="sr-only">Show items</span>
                </th>
                <th className="px-4 py-3 font-semibold">Bill</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 text-right font-semibold">Amount</th>
                <th className="px-4 py-3 text-right font-semibold">Paid</th>
                <th className="px-4 py-3 text-right font-semibold">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {record.bills.map((bill) => {
                const isOpen = expanded.has(bill.id)
                return (
                  <Fragment key={bill.id}>
                    <tr className="border-b border-[var(--border)] last:border-0">
                      <td className="px-2 py-3">
                        <button
                          type="button"
                          onClick={() => toggleBill(bill.id)}
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? 'Hide' : 'Show'} items for bill ${bill.id.slice(0, 10).toUpperCase()}`}
                          className="grid h-7 w-7 place-items-center rounded text-[var(--text-faint)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                        >
                          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        {bill.id.slice(0, 10).toUpperCase()}
                        <span className="ml-2 text-[11px] font-normal text-[var(--text-faint)]">{bill.items.length} item{bill.items.length === 1 ? '' : 's'}</span>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{bill.client_name}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{formatDate(bill.created_at)}</td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)]">{money(bill.grand_total ?? bill.total_amount)}</td>
                      <td className="px-4 py-3 text-right text-[var(--text-secondary)]">{money(bill.paid_amount ?? 0)}</td>
                      <td className="px-4 py-3 text-right font-bold text-[var(--danger-deep)]">
                        {money(bill.outstanding_amount ?? (bill.grand_total ?? bill.total_amount ?? 0))}
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]">
                        <td colSpan={7} className="px-4 py-3">
                          {bill.items.length === 0 ? (
                            <p className="text-[12px] text-[var(--text-tertiary)]">No line items were recorded on this bill.</p>
                          ) : (
                            <table className="w-full text-[12px]">
                              <thead>
                                <tr className="text-[10.5px] uppercase tracking-wide text-[var(--text-faint)]">
                                  <th className="py-1 text-left font-semibold">Item</th>
                                  <th className="py-1 text-right font-semibold">Qty</th>
                                  <th className="py-1 text-right font-semibold">Unit price</th>
                                  <th className="py-1 text-right font-semibold">Line total</th>
                                </tr>
                              </thead>
                              <tbody>
                                {bill.items.map((item, index) => (
                                  <tr key={`${item.item_name}-${index}`} className="border-t border-[var(--border)]">
                                    <td className="py-1.5 text-[var(--text-primary)]">
                                      {item.item_name}
                                      {item.piece_count ? <span className="text-[var(--text-faint)]"> · {quantityFormat.format(item.piece_count)} pcs</span> : null}
                                    </td>
                                    <td className="py-1.5 text-right tabular-nums text-[var(--text-secondary)]">{quantityFormat.format(item.quantity)}</td>
                                    <td className="py-1.5 text-right tabular-nums text-[var(--text-secondary)]">{money(item.unit_price)}</td>
                                    <td className="py-1.5 text-right font-semibold tabular-nums text-[var(--text-primary)]">{money(item.line_total)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <PrintTarget>
        <ConsolidatedInvoiceTemplate
          ref={printRef}
          bills={record.bills}
          dateFrom={record.dateFrom}
          dateTo={record.dateTo}
          invoiceNo={record.invoiceNo}
          clientAddress={record.clientAddress}
          managerSignature={record.managerSignature}
          includePrefix={record.includePrefix}
          includePaymentDetails={includePaymentDetails}
          bankDetails={includePaymentDetails ? record.bankDetails : undefined}
          generatedAt={record.createdAt}
        />
      </PrintTarget>

      <ConfirmDialog
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        title={`Delete ${record.invoiceNo}?`}
        description="The invoice will be hidden and its bills can be included in a new consolidated invoice."
        confirmLabel="Delete invoice"
      />
    </div>
  )
}
