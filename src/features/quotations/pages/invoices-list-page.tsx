import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { FileText, Plus, Search, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../../../components/ui/badge'
import { PageHeader } from '../../../components/ui/page-header'
import { Button } from '../../../components/ui/button'
import { ConfirmDialog } from '../../../components/ui/confirm-dialog'
import { EmptyState } from '../../../components/ui/empty-state'
import { formatDate } from '../../../lib/utils'
import { listEmptyCopy } from '../../../lib/list-empty-state'
import {
  customersOf,
  listConsolidatedInvoices,
  mergeInvoiceRecords,
  recordFromBills,
  saveConsolidatedInvoice,
  softDeleteConsolidatedInvoice,
  type ConsolidatedInvoiceRecord,
  type InvoiceDisplayRecord,
} from '../../../lib/consolidated-invoices'
import { billService, type ServerInvoice } from '../services/bill.service'
import type { Bill } from '../../../types/bill'
import { isInvoiceOverdue } from '../../../lib/invoice-due'

const moneyFormat = new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const money = (n: number) => `LKR ${moneyFormat.format(n)}`

const PAY_TONE: Record<string, 'neutral' | 'warning' | 'success' | 'danger'> = {
  ISSUED: 'neutral',
  PARTIALLY_PAID: 'warning',
  PAID: 'success',
  CANCELLED: 'danger',
}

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
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  const [deleting, setDeleting] = useState<ConsolidatedInvoiceRecord | null>(null)
  const [serverInvoices, setServerInvoices] = useState<ServerInvoice[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    const refresh = () => setRecords(listConsolidatedInvoices())
    window.addEventListener('storage', refresh)
    window.addEventListener('lovelaundry:consolidated-invoices', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('lovelaundry:consolidated-invoices', refresh)
    }
  }, [])

  // The server is the source of truth across devices; this page still keeps
  // the local snapshots for instant printing.
  useEffect(() => {
    let cancelled = false
    void billService
      .getInvoices({ limit: 200 })
      .then((response) => {
        if (!cancelled) setServerInvoices(response.items ?? [])
      })
      .catch(() => {
        if (!cancelled) setServerInvoices([])
      })
    return () => { cancelled = true }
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

  /** Local records plus server invoices this browser has never seen. */
  const displayRecords = useMemo(
    () => mergeInvoiceRecords(records, serverInvoices),
    [records, serverInvoices],
  )

  const confirmDelete = () => {
    if (!deleting) return
    const record = deleting
    softDeleteConsolidatedInvoice(record.id)
    // A local delete must release the server invoice too, otherwise its bills
    // stay marked as invoiced forever.
    if (record.serverId) {
      void billService.cancelInvoice(record.serverId).catch((cause: unknown) => {
        toast.warning(
          `Deleted here, but the server invoice could not be cancelled: ${cause instanceof Error ? cause.message : 'unknown error'}`,
        )
      })
    }
    setRecords(listConsolidatedInvoices())
    setDeleting(null)
  }

  /** Open a local record directly, or pull a server invoice into this browser. */
  const openRecord = async (record: InvoiceDisplayRecord) => {
    if (!record.remoteOnly) {
      navigate(`/invoices/${record.id}`)
      return
    }
    if (!record.serverId) return
    setBusyId(record.id)
    try {
      const bills = (
        await Promise.all(
          (record.serverBillIds ?? []).map((id) => billService.getBill(id).catch(() => null)),
        )
      ).filter((bill): bill is Bill => Boolean(bill))
      const local = recordFromBills({
        id: record.serverId,
        createdAt: record.createdAt,
        dateFrom: record.dateFrom,
        dateTo: record.dateTo,
        bills,
        invoiceNo: record.invoiceNo,
      })
      saveConsolidatedInvoice({
        ...local,
        serverId: record.serverId,
        paymentStatus: record.paymentStatus,
        totalBilled: record.totalBilled,
        totalPaid: record.totalPaid,
        totalOutstanding: record.totalOutstanding,
      })
      navigate(`/invoices/${record.serverId}`)
    } catch (cause) {
      toast.error(`Could not load the invoice: ${cause instanceof Error ? cause.message : 'unknown error'}`)
    } finally {
      setBusyId(null)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return displayRecords
    return displayRecords.filter((r) => {
      const customer = r.remoteOnly ? r.remoteClientName ?? '' : customersOf(r)
      return (
        r.invoiceNo.toLowerCase().includes(q) ||
        customer.toLowerCase().includes(q) ||
        r.dateFrom.includes(q) ||
        r.dateTo.includes(q)
      )
    })
  }, [displayRecords, query])

  const totals = displayRecords.reduce(
    (acc, record) => ({
      billed: acc.billed + (record.totalBilled ?? 0),
      paid: acc.paid + (record.totalPaid ?? 0),
      outstanding: acc.outstanding + (record.totalOutstanding ?? 0),
    }),
    { billed: 0, paid: 0, outstanding: 0 },
  )

  const filtersActive = Boolean(query.trim())
  const emptyCopy = listEmptyCopy({
    // With no records at all, filters cannot be the reason the list is empty.
    filtersActive: filtersActive && displayRecords.length > 0,
    emptyTitle: 'No consolidated invoices yet',
    emptyDetail: 'Create and print a consolidated invoice from unpaid bills. It will appear here with its number, period and total.',
  })

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="Invoices"
        subtitle={`Consolidated invoices · ${displayRecords.length} record${displayRecords.length === 1 ? '' : 's'}`}
        breadcrumb={[{ label: 'Dashboard', href: '/' }, { label: 'Invoices' }]}
        actions={
          <Link to="/invoices/new">
            <Button variant="primary">
              <Plus className="h-4 w-4 mr-2" /> New Consolidated Invoice
            </Button>
          </Link>
        }
      />

      {displayRecords.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Invoices', String(displayRecords.length), 'var(--text-primary)'],
            ['Total invoiced', money(totals.billed), 'var(--text-primary)'],
            ['Paid', money(totals.paid), 'var(--success-text)'],
            ['Outstanding', money(totals.outstanding), 'var(--danger-deep)'],
          ].map(([label, value, color]) => (
            <div key={label} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-faint)]">{label}</p>
              <p className="mt-0.5 truncate text-[20px] font-bold tabular-nums" style={{ color }}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {displayRecords.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice number or customer"
              className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger-deep)] focus:ring-2 focus:ring-[var(--danger-deep)]/10"
            />
          </div>
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={() => setQuery('')}>
              <X className="h-3.5 w-3.5" /> Clear filters
            </Button>
          )}
        </div>
      )}

      {displayRecords.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-[18px]" aria-hidden />}
          title={emptyCopy.title}
          description={emptyCopy.detail}
          action={
            <Link to="/invoices/new">
              <Button variant="primary"><Plus className="h-4 w-4 mr-2" /> New Consolidated Invoice</Button>
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          kind="search"
          title={emptyCopy.title}
          description={emptyCopy.detail}
          action={
            <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] uppercase tracking-wide text-[var(--text-faint)]">
                  <th className="px-4 py-3 font-semibold">Invoice</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Period</th>
                  <th className="px-4 py-3 font-semibold">Customers</th>
                  <th className="px-4 py-3 text-right font-semibold">Bills</th>
                  <th className="px-4 py-3 text-right font-semibold">Outstanding</th>
                  <th className="px-4 py-3 font-semibold">Payment</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => (
                  <tr key={record.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-hover)]">
                    <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                      <span className="inline-flex items-center gap-2">
                        {record.invoiceNo}
                        {record.remoteOnly ? <Badge tone="info" dot>Server</Badge> : null}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{formatDate(record.createdAt)}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{record.dateFrom || '—'} → {record.dateTo || '—'}</td>
                    <td className="max-w-[220px] truncate px-4 py-3 text-[var(--text-secondary)]" title={record.remoteOnly ? record.remoteClientName : customersOf(record)}>
                      {record.remoteOnly ? record.remoteClientName ?? '—' : customersOf(record)}
                    </td>
                    <td className="px-4 py-3 text-right text-[var(--text-secondary)]">
                      {record.remoteOnly ? record.serverBillIds?.length ?? 0 : record.bills.length}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[var(--danger-deep)]">{money(record.totalOutstanding)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {record.serverId ? (
                          <Badge tone={PAY_TONE[(record.paymentStatus ?? 'ISSUED').toUpperCase()] ?? 'neutral'} dot>
                            {(record.paymentStatus ?? 'ISSUED').replaceAll('_', ' ').toLowerCase()}
                          </Badge>
                        ) : (
                          <Badge tone="warning" dot>Local only</Badge>
                        )}
                        {isInvoiceOverdue({ createdAt: record.createdAt, paymentStatus: record.paymentStatus }) ? (
                          <Badge tone="danger" dot>Overdue</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="xs"
                          loading={busyId === record.id}
                          onClick={() => void openRecord(record)}
                        >
                          View / Print
                        </Button>
                        {record.remoteOnly ? null : (
                          <Button
                            variant="danger-ghost"
                            size="xs"
                            onClick={() => setDeleting(record)}
                            aria-label={`Delete ${record.invoiceNo}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                          </Button>
                        )}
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
