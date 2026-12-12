import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Plus, Search, Trash2 } from 'lucide-react'
import { Breadcrumb } from '../../../components/ui/breadcrumb'
import { Button } from '../../../components/ui/button'
import { ConfirmDialog } from '../../../components/ui/confirm-dialog'
import { EmptyState } from '../../../components/ui/empty-state'
import { formatDate } from '../../../lib/utils'
import {
  customersOf,
  listConsolidatedInvoices,
  saveConsolidatedInvoice,
  softDeleteConsolidatedInvoice,
  type ConsolidatedInvoiceRecord,
} from '../../../lib/consolidated-invoices'
import { billService } from '../services/bill.service'

const money = (n: number) => `LKR ${n.toFixed(2)}`

function totalsOf(bills: ConsolidatedInvoiceRecord['bills']) {
  const totalBilled = bills.reduce((s, b) => s + (b.grand_total ?? b.total_amount ?? 0), 0)
  const totalPaid = bills.reduce((s, b) => s + (b.paid_amount ?? 0), 0)
  const totalOutstanding = bills.reduce(
    (s, b) => s + (b.outstanding_amount ?? (b.grand_total ?? b.total_amount ?? 0)), 0,
  )
  return { totalBilled, totalPaid, totalOutstanding }
}

async function refreshRecord(record: ConsolidatedInvoiceRecord): Promise<ConsolidatedInvoiceRecord> {
  const fetched = await Promise.all(record.bills.map(async (b) => {
    try { return await billService.getBill(b.id) } catch { return null }
  }))
  const byId = new Map(fetched.filter(Boolean).map((b) => [b!.id, b!]))
  let changed = false
  const mergedBills = record.bills.map((b) => {
    const fresh = byId.get(b.id)
    if (!fresh) return b
    const merged = { ...b, ...fresh }
    if (JSON.stringify(merged) !== JSON.stringify(b)) changed = true
    return merged
  })
  if (!changed) return record
  const next = { ...record, bills: mergedBills, ...totalsOf(mergedBills) }
  saveConsolidatedInvoice(next)
  return next
}

export default function InvoicesListPage() {
  const [records, setRecords] = useState<ConsolidatedInvoiceRecord[]>(() => listConsolidatedInvoices())
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState<ConsolidatedInvoiceRecord | null>(null)

  useEffect(() => {
    const refresh = () => setRecords(listConsolidatedInvoices())
    window.addEventListener('storage', refresh)
    window.addEventListener('lovelaundry:consolidated-invoices', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('lovelaundry:consolidated-invoices', refresh)
    }
  }, [])

  // Refresh stored snapshots from live bills so adjustments/payments reflect.
  useEffect(() => {
    let cancelled = false
    const current = listConsolidatedInvoices()
    if (current.length === 0) return
    void (async () => {
      const next = await Promise.all(current.map(refreshRecord))
      if (cancelled) return
      // Only update state if something changed.
      const changed = next.some((r, i) => JSON.stringify(r) !== JSON.stringify(current[i]))
      if (changed) setRecords(listConsolidatedInvoices())
    })()
    return () => { cancelled = true }
  }, [])

  const confirmDelete = () => {
    if (!deleting) return
    softDeleteConsolidatedInvoice(deleting.id)
    setRecords(listConsolidatedInvoices())
    setDeleting(null)
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return records
    return records.filter((r) =>
      r.invoiceNo.toLowerCase().includes(q) ||
      customersOf(r).toLowerCase().includes(q) ||
      r.dateFrom.includes(q) || r.dateTo.includes(q),
    )
  }, [records, query])

  const totalInvoiced = records.reduce((s, r) => s + (r.totalBilled ?? r.totalOutstanding), 0)

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'Dashboard', href: '/' }, { label: 'Invoices' }]} />
          <h1 className="text-dashboard-title mt-1">Invoices</h1>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
            Consolidated invoices created in this browser · {records.length} record{records.length === 1 ? '' : 's'}
          </p>
        </div>
        <Link to="/invoices/new">
          <Button variant="primary">
            <Plus className="h-4 w-4 mr-2" /> New Consolidated Invoice
          </Button>
        </Link>
      </div>

      {records.length > 0 && (
        <div className="flex flex-wrap gap-3">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-faint)]">Invoices created</p>
            <p className="mt-0.5 text-[20px] font-bold text-[var(--text-primary)]">{records.length}</p>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-faint)]">Total invoiced</p>
            <p className="mt-0.5 text-[20px] font-bold text-[var(--danger-deep)]">
              {money(totalInvoiced)}
            </p>
          </div>
        </div>
      )}

      {records.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoice number or customer"
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger-deep)] focus:ring-2 focus:ring-[var(--danger-deep)]/10"
          />
        </div>
      )}

      {records.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-[18px]" aria-hidden />}
          title="No consolidated invoices yet"
          description="Create and print a consolidated invoice from unpaid bills. It will appear here with its number, period and total."
          action={
            <Link to="/invoices/new">
              <Button variant="primary"><Plus className="h-4 w-4 mr-2" /> New Consolidated Invoice</Button>
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState kind="search" description={`No invoices match “${query}”.`} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] uppercase tracking-wide text-[var(--text-faint)]">
                  <th className="px-4 py-3 font-semibold">Invoice</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 font-semibold">Customers</th>
                  <th className="px-4 py-3 text-right font-semibold">Bills</th>
                  <th className="px-4 py-3 text-right font-semibold">Outstanding</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => (
                  <tr key={record.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-hover)]">
                    <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{record.invoiceNo}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{formatDate(record.createdAt)}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{record.dateFrom || '—'} → {record.dateTo || '—'}</td>
                    <td className="max-w-[220px] truncate px-4 py-3 text-[var(--text-secondary)]" title={customersOf(record)}>{customersOf(record)}</td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)]">{record.bills.length}</td>
                    <td className="px-4 py-3 text-right font-bold text-[var(--danger-deep)]">{money(record.totalOutstanding)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/invoices/${record.id}`}
                          className="inline-flex rounded-md border border-[var(--border)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--danger-deep)] hover:text-[var(--danger-deep)]"
                        >
                          View / Print
                        </Link>
                        <Button
                          variant="danger-ghost"
                          size="xs"
                          onClick={() => setDeleting(record)}
                          aria-label={`Delete ${record.invoiceNo}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={deleting ? `Delete ${deleting.invoiceNo}?` : 'Delete invoice?'}
        description="The invoice will be hidden and its bills can be included in a new consolidated invoice."
        confirmLabel="Delete invoice"
      />
    </div>
  )
}
