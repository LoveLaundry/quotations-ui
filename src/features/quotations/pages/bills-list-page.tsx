import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Search, Receipt, X, Calendar, Download, BadgeCheck, Archive, AlertTriangle, Wallet, Boxes, RotateCw, Link2 } from 'lucide-react'
import { Button } from '../../../components/ui/button'
import { Badge } from '../../../components/ui/badge'
import { BillStatusBadge } from '../../../components/ui/bill-status-badge'
import { EmptyState } from '../../../components/ui/empty-state'
import { ErrorState } from '../../../components/ui/error-state'
import { Skeleton } from '../../../components/ui/skeleton'
import { Breadcrumb } from '../../../components/ui/breadcrumb'
import { SyncStatusBar } from '../../../components/ui/sync-status-bar'
import { formatDate } from '../../../lib/utils'
import { formatRs } from '../../pos/lib/pos'
import { useBills, useUnbilledGatePasses, useDeleteBill } from '../hooks/useBills'
import { CompactMetrics, type MetricItem } from '../components/compact-metrics'
import { QuickViewModal } from '../components/quick-view-modal'
import { EntityCardActions } from '../components/entity-card-actions'
import { HotelBadge } from '../components/hotel-badge'
import { StatusSectionList, type StatusSection } from '../components/status-section-list'
import { DataTable, type Column } from '../../../components/ui/data-table'
import { ConfirmDialog } from '../../../components/ui/confirm-dialog'
import { useHotelScope } from '../../../context/HotelContext'
import type { Bill } from '../../../types/bill'
import type { UnbilledGatePass } from '../../../types/bill'

const SECTION_ORDER = ['outstanding', 'unbilled', 'paid', 'history'] as const
type SectionKey = (typeof SECTION_ORDER)[number]

function isPaid(bill: Bill) {
    return bill.payment_status === 'PAID' || (bill.outstanding_amount ?? 0) <= 0
}

function bucketFor(bill: Bill): SectionKey {
    if (bill.payment_status === 'CANCELLED') return 'history'
    if (isPaid(bill)) return 'paid'
    return 'outstanding'
}

export default function BillsListPage() {
    const navigate = useNavigate()
    const { hotel, hotelId } = useHotelScope()

    const [searchInput, setSearchInput] = useState('')
    const [search, setSearch] = useState('')
    const [dateFrom, setDateFrom] = useState('')
    const [dateTo, setDateTo] = useState('')

    const [quickView, setQuickView] = useState<Bill | null>(null)
    const [deleting, setDeleting] = useState<Bill | null>(null)
    const deleteBill = useDeleteBill()

    const [view, setView] = useState<'cards' | 'table'>(() => {
        try {
            return localStorage.getItem('ll-bills-view') === 'table' ? 'table' : 'cards'
        } catch {
            return 'cards'
        }
    })

    const setViewPersisted = (next: 'cards' | 'table') => {
        setView(next)
        try {
            localStorage.setItem('ll-bills-view', next)
        } catch {
            // storage unavailable (private mode etc.) — preference just won't persist
        }
    }

    useEffect(() => {
        const t = setTimeout(() => setSearch(searchInput.trim()), 350)
        return () => clearTimeout(t)
    }, [searchInput])

    const { data, isLoading, isError, error } = useBills({
        search: search || undefined,
        client_name: hotel,
        hotel_id: hotelId,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        skip: 0,
        limit: 500,
    })

    const { data: unbilled = [] } = useUnbilledGatePasses(hotel, true, hotelId)

    const bills = data?.items ?? []
    const hasFilters = Boolean(search || dateFrom || dateTo)

    const clearFilters = () => {
        setSearchInput('')
        setSearch('')
        setDateFrom('')
        setDateTo('')
    }

    const kpis: MetricItem[] = useMemo(() => {
        const outstanding = bills.reduce(
            (sum, b) =>
                sum +
                (b.payment_status === 'CANCELLED'
                    ? 0
                    : Math.max(0, b.outstanding_amount ?? ((b.grand_total ?? b.total_amount) - (b.paid_amount ?? 0)))),
            0,
        )
        const paidTotal = bills.reduce(
            (sum, b) =>
                sum +
                (b.payment_status === 'CANCELLED'
                    ? 0
                    : isPaid(b)
                        ? (b.grand_total ?? b.total_amount)
                        : (b.paid_amount ?? 0)),
            0,
        )
        const unbilledQty = unbilled.reduce((sum, u) => sum + (u.total_unbilled_qty ?? 0), 0)
        const totalUnbilled = unbilled.length
        return [
            { id: 'total', label: 'Bills', value: bills.length, icon: <Receipt size={15} />, tone: 'blue' },
            { id: 'outstanding', label: 'Outstanding', value: outstanding, icon: <Wallet size={15} />, tone: 'red', money: true },
            { id: 'paid', label: 'Collected', value: paidTotal, icon: <BadgeCheck size={15} />, tone: 'green', money: true },
            { id: 'unbilled', label: 'Unbilled gate passes', value: totalUnbilled, icon: <Boxes size={15} />, tone: 'amber' },
            { id: 'unbilled-qty', label: 'Unbilled items', value: unbilledQty, icon: <Archive size={15} />, tone: 'gray' },
        ]
    }, [bills, unbilled])

    const sections = useMemo<StatusSection<Bill | UnbilledGatePass>[]>(() => {
        const outstanding: Bill[] = []
        const paid: Bill[] = []
        const history: Bill[] = []
        for (const bill of bills) {
            const bucket = bucketFor(bill)
            if (bucket === 'outstanding') outstanding.push(bill)
            else if (bucket === 'paid') paid.push(bill)
            else history.push(bill)
        }
        const sortMoney = (a: Bill, b: Bill) => (b.outstanding_amount ?? 0) - (a.outstanding_amount ?? 0)
        outstanding.sort(sortMoney)

        const defs: Record<SectionKey, { label: string; icon: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'red' | 'gray' }> = {
            outstanding: { label: 'Outstanding', icon: <Wallet size={13} />, tone: 'red' },
            unbilled: { label: 'Unbilled', icon: <Boxes size={13} />, tone: 'amber' },
            paid: { label: 'Paid', icon: <BadgeCheck size={13} />, tone: 'green' },
            history: { label: 'History', icon: <Archive size={13} />, tone: 'gray' },
        }

        const sections: StatusSection<Bill | UnbilledGatePass>[] = SECTION_ORDER.map(key => ({
            key,
            label: defs[key].label,
            icon: defs[key].icon,
            tone: defs[key].tone,
            items: key === 'unbilled' ? unbilled : key === 'outstanding' ? outstanding : key === 'paid' ? paid : history,
            renderItem: (item: Bill | UnbilledGatePass, _index: number) =>
                key === 'unbilled' ? renderUnbilledCard(item as UnbilledGatePass) : renderBillCard(item as Bill),
        }))

        return sections
    }, [bills, unbilled])

    const billColumns = useMemo<Column<Bill>[]>(
        () => [
            {
                key: 'client',
                header: 'Client',
                render: (bill) => <span className="font-medium text-[var(--text-primary)]">{bill.client_name}</span>,
            },
            {
                key: 'type',
                header: 'Type',
                render: (bill) => <span className="text-[var(--text-muted)]">{bill.quotation_title || 'Price List'}</span>,
            },
            {
                key: 'items',
                header: 'Items',
                align: 'right',
                numeric: true,
                render: (bill) => <span className="tabular-nums">{bill.total_quantity ?? bill.items.length}</span>,
            },
            {
                key: 'total',
                header: 'Total',
                align: 'right',
                numeric: true,
                render: (bill) => <span className="font-semibold tabular-nums text-[var(--text-primary)]">{formatRs(bill.grand_total ?? bill.total_amount)}</span>,
            },
            {
                key: 'paid',
                header: 'Paid',
                align: 'right',
                numeric: true,
                render: (bill) => <span className="tabular-nums">{formatRs(bill.paid_amount ?? 0)}</span>,
            },
            {
                key: 'balance',
                header: 'Balance',
                align: 'right',
                numeric: true,
                render: (bill) => (
                    <span className="tabular-nums">{formatRs(Math.max(0, (bill.grand_total ?? bill.total_amount) - (bill.paid_amount ?? 0)))}</span>
                ),
            },
            { key: 'status', header: 'Status', render: (bill) => <BillStatusBadge status={bill.payment_status} /> },
            {
                key: 'date',
                header: 'Date',
                render: (bill) => <span className="text-[var(--text-secondary)]">{formatDate(bill.created_at)}</span>,
            },
        ],
        [],
    )

    const handleExportCsv = () => {
        if (!bills.length) return
        const headers = [
            'Bill ID',
            'Client Name',
            'Quotation Title',
            'Total Quantity',
            'Total Amount',
            'Grand Total',
            'Paid Amount',
            'Outstanding Amount',
            'Status',
            'Date',
        ]
        const rows = bills.map(bill => [
            bill.id,
            bill.client_name,
            bill.quotation_title || 'N/A',
            bill.total_quantity,
            bill.total_amount,
            bill.grand_total ?? bill.total_amount,
            bill.paid_amount || 0,
            bill.outstanding_amount ?? bill.total_amount,
            bill.payment_status || 'DRAFT',
            formatDate(bill.created_at),
        ])
        const escapeCsv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
        const csv = [headers, ...rows].map(row => row.map(escapeCsv).join(',')).join('\r\n')
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = 'bills_export.csv'
        anchor.click()
        URL.revokeObjectURL(url)
    }

    const confirmDelete = () => {
        if (!deleting) return
        deleteBill.mutate(deleting.id, {
            onSettled: () => setDeleting(null),
        })
    }

    const renderBillCard = (bill: Bill) => {
        const grandTotal = bill.grand_total ?? bill.total_amount
        const paid = bill.paid_amount ?? 0
        const isDraft = (bill.payment_status ?? 'DRAFT') === 'DRAFT'
        const owed = bill.payment_status === 'CANCELLED' ? 0 : Math.max(0, bill.outstanding_amount ?? (grandTotal - paid))
        const balance = Math.max(0, owed)
        const progress = grandTotal > 0 ? Math.min(1, paid / grandTotal) : 0
        const itemCount = bill.total_quantity ?? (bill.items ?? []).length

        return (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-xs)] transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            bill.payment_status === 'PAID'
                                ? 'bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success-border)]'
                                : bill.payment_status === 'PARTIALLY_PAID'
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger-border)]'
                                    : 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger-border)]'
                        }`}>
                            <Receipt className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                                {!hotel && <HotelBadge name={bill.client_name} />}
                                {hotel && (
                                    <p className="truncate text-base font-semibold text-[var(--text-primary)]">{bill.client_name}</p>
                                )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[var(--text-faint)]">
                                {bill.quotation_title || 'Price List'}
                            </p>
                        </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <BillStatusBadge status={bill.payment_status} />
                        <Badge variant="secondary">{itemCount} items</Badge>
                    </div>
                </div>

                <div className="mt-3">
                    <span className="block text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
                        {formatRs(grandTotal)}
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--text-faint)]">
                        {itemCount} item{itemCount === 1 ? '' : 's'} · {formatDate(bill.created_at)}
                    </span>
                </div>

                {isDraft ? (
                    <p className="mt-2.5 text-xs font-medium text-[var(--text-muted)]">Not yet issued</p>
                ) : (
                    <div className="mt-2.5">
                        <div
                            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]"
                            role="progressbar"
                            aria-valuenow={Math.round(progress * 100)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                        >
                            <div
                                className="h-full rounded-full bg-[var(--success-text)]"
                                style={{ width: `${Math.max(0, Math.min(100, Math.round(progress * 100)))}%` }}
                            />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-medium text-[var(--success-text)]">Paid {formatRs(paid)}</span>
                            <span className={`font-semibold ${balance > 0 ? 'text-[var(--danger-text)]' : 'text-[var(--text-primary)]'}`}>
                                Balance {formatRs(balance)}
                            </span>
                        </div>
                    </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                        {bill.gate_pass_id ? (
                            <Link to={`/gate-passes/${bill.gate_pass_id}`} className="font-mono text-[11px] font-semibold text-[var(--success-text)] hover:text-[var(--success-text)]">
                                View gate pass
                            </Link>
                        ) : (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate('/gate-passes/new', { state: { billId: String(bill.id), clientName: bill.client_name } })}
                            >
                                <Link2 size={13} aria-hidden="true" />
                                Link gate pass
                            </Button>
                        )}
                    </div>
                    <EntityCardActions
                        onQuickView={() => setQuickView(bill)}
                        onOpen={() => navigate(`/bills/${bill.id}`)}
                        onEdit={() => navigate(`/bills/${bill.id}`)}
                        onDelete={() => setDeleting(bill)}
                    />
                </div>
            </div>
        )
    }

    const renderUnbilledCard = (gp: UnbilledGatePass) => {
        return (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-xs)] transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger-text)]">
                            <Boxes className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="font-mono text-[12px] font-semibold text-[var(--text-primary)]">{gp.gate_pass_number}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                {!hotel && <HotelBadge name={gp.client_name} />}
                                {hotel && (
                                    <p className="truncate text-[12px] text-[var(--text-muted)]">{gp.client_name || '—'}</p>
                                )}
                            </div>
                            <p className="mt-1 text-[11px] text-[var(--text-faint)]">{formatDate(gp.receiving_date)}</p>
                        </div>
                    </div>
                    <span className="rounded-full border border-[var(--danger-border)] bg-[var(--danger-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--danger-text)]">
                        {gp.total_unbilled_qty} pcs
                    </span>
                </div>

                <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-2.5">
                    {(gp.unbilled_items ?? []).slice(0, 3).map(item => (
                        <div key={item.item_name} className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="truncate font-medium text-[var(--text-primary)]">{item.item_name}</span>
                            <span className="shrink-0 font-semibold text-[var(--danger-text)]">+{item.unbilled_qty}</span>
                        </div>
                    ))}
                    {(gp.unbilled_items ?? []).length > 3 && (
                        <p className="text-[11px] text-[var(--text-faint)]">
                            +{(gp.unbilled_items ?? []).length - 3} more item{(gp.unbilled_items ?? []).length - 3 > 1 ? 's' : ''}
                        </p>
                    )}
                    {(gp.total_rewashed_qty ?? 0) > 0 && (
                        <div className="flex items-start justify-between gap-2 text-[12px]">
                            <span className="inline-flex items-center gap-1.5 truncate text-[var(--success-text)]">
                                <RotateCw size={12} className="shrink-0" />
                                <span className="truncate">Free re-wash · not billed
                                    {(gp.rewashed_items ?? []).length > 0
                                        ? ` (${(gp.rewashed_items ?? []).map(r => r.item_name).join(', ')})`
                                        : ''}
                                </span>
                            </span>
                            <span className="shrink-0 font-semibold text-[var(--success-text)]">+{gp.total_rewashed_qty}</span>
                        </div>
                    )}
                </div>

                <div className="mt-2 flex items-center justify-between border-t border-[var(--border)] pt-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--danger-text)]">
                        <AlertTriangle size={11} /> Ready to bill
                    </span>
                    <EntityCardActions
                        onOpen={() => navigate(`/gate-passes/${gp.id}`)}
                        onEdit={() => navigate(`/gate-passes/${gp.id}`)}
                    />
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-5 pb-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <Breadcrumb items={[{ label: 'Dashboard', href: '/' }, { label: 'Bills' }]} />
                    <h1 className="text-dashboard-title mt-1">Bills</h1>
                    <p className="text-[13px] text-[var(--text-faint)] mt-0.5">
                        Billing and collections — organized by hotel.
                    </p>
                    <div className="mt-1.5">
                        <span className="text-[12px] font-medium text-[var(--text-muted)]">
                            {isLoading ? 'Loading…' : `${bills.length} bill${bills.length !== 1 ? 's' : ''}`}
                            {hotel ? ` · ${hotel}` : ' · All hotels'}
                        </span>
                        <SyncStatusBar queryKey={['bills']} label="Bills" className="mt-2" />
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div
                        className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
                        role="group"
                        aria-label="Bills view"
                    >
                        {(['cards', 'table'] as const).map((option) => (
                            <button
                                key={option}
                                type="button"
                                onClick={() => setViewPersisted(option)}
                                aria-pressed={view === option}
                                className={`h-8 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                                    view === option
                                        ? 'bg-[var(--surface-2)] text-[var(--text-primary)]'
                                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                }`}
                            >
                                {option === 'cards' ? 'Cards' : 'Table'}
                            </button>
                        ))}
                    </div>
                    <Button variant="secondary" onClick={handleExportCsv} disabled={!bills.length}>
                        <Download className="h-4 w-4 mr-2" /> Export CSV
                    </Button>
                    <Link to="/bills/new">
                        <Button>
                            <Plus className="h-4 w-4" /> New Bill
                        </Button>
                    </Link>
                </div>
            </div>

            {isLoading ? (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} className="h-20" />
                    ))}
                </div>
            ) : (
                <CompactMetrics items={kpis} />
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
                    <input
                        type="text"
                        value={searchInput}
                        onChange={e => setSearchInput(e.target.value)}
                        placeholder={`Search ${hotel ? hotel : 'all hotels'} by client, quotation title, or item…`}
                        className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-8 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10 shadow-sm"
                    />
                    {searchInput && (
                        <button
                            type="button"
                            onClick={() => setSearchInput('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)] hover:text-[var(--text-primary)] cursor-pointer"
                            aria-label="Clear search"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <div className="relative">
                        <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
                        <input
                            type="date"
                            value={dateFrom}
                            onChange={e => setDateFrom(e.target.value)}
                            className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10 shadow-sm"
                        />
                    </div>
                    <span className="text-[12px] text-[var(--text-faint)]">to</span>
                    <input
                        type="date"
                        value={dateTo}
                        onChange={e => setDateTo(e.target.value)}
                        className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10 shadow-sm"
                    />
                    {hasFilters && (
                        <Button variant="ghost" size="sm" onClick={clearFilters}>
                            Clear
                        </Button>
                    )}
                </div>
            </div>

            {isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-32" />
                    ))}
                </div>
            ) : isError ? (
                <ErrorState description={error instanceof Error ? error.message : 'Unable to load bills'} />
            ) : bills.length === 0 && unbilled.length === 0 ? (
                <EmptyState
                    title="No bills found"
                    description={
                        hasFilters
                            ? 'No bills match your search or date range.'
                            : hotel
                                ? 'No bills or unbilled gate passes for the selected hotel.'
                                : 'Create your first bill from an existing quotation.'
                    }
                    action={
                        !hasFilters && (
                            <Link to="/bills/new">
                                <Button>
                                    <Plus className="h-4 w-4" /> New Bill
                                </Button>
                            </Link>
                        )
                    }
                />
            ) : view === 'table' ? (
                <DataTable
                    columns={billColumns}
                    data={bills}
                    rowKey={(bill) => String(bill.id)}
                    onRowClick={(bill) => navigate(`/bills/${bill.id}`)}
                    mobilePrimary={['client', 'status']}
                    caption={`${bills.length} bill${bills.length === 1 ? '' : 's'}`}
                />
            ) : sections.some(section => section.items.length > 0) ? (
                <StatusSectionList sections={sections} />
            ) : (
                <EmptyState
                    title="Nothing matches these filters"
                    description="Try widening the search or date range."
                    action={
                        <Button variant="secondary" size="sm" onClick={clearFilters}>
                            Clear filters
                        </Button>
                    }
                />
            )}

            <QuickViewModal open={!!quickView} onOpenChange={open => !open && setQuickView(null)} type="bill" entity={quickView} />

            <ConfirmDialog
                open={!!deleting}
                title={`Delete bill${deleting ? ` for ${deleting.client_name}` : ''}?`}
                message={`Deleting is permanent and cannot be undone.${deleting && (deleting.payment_status === 'PAID' || (deleting.paid_amount ?? 0) > 0) ? ' This bill has payments recorded.' : ''}`}
                confirmLabel="Delete"
                cancelLabel="Cancel"
                loading={deleteBill.isPending}
                onConfirm={confirmDelete}
                onCancel={() => setDeleting(null)}
            />
        </div>
    )
}