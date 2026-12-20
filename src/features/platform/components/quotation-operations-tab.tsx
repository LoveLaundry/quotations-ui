import { Fragment, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Hotel,
  Link2,
  PackageOpen,
  ReceiptText,
  ScanLine,
  Store,
  Unlink,
} from 'lucide-react'
import { Badge, type BadgeTone } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import type { PlatformHierarchyData } from '../services/hierarchy.service'
import { buildQuotationOperationRows, type QuotationOperationRow } from '../lib/quotation-operations'

const money = (value: number) =>
  `LKR ${new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}`

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: 'warning',
  received: 'info',
  washing: 'info',
  pressing: 'info',
  folding: 'info',
  packing: 'info',
  ready: 'success',
  out_for_delivery: 'info',
  delivered: 'success',
  cancelled: 'danger',
}

type LinkedFilter = 'all' | 'linked' | 'unlinked'

const FILTERS: { value: LinkedFilter; label: string }[] = [
  { value: 'all', label: 'All contracts' },
  { value: 'linked', label: 'Linked' },
  { value: 'unlinked', label: 'Unlinked' },
]

export function QuotationOperationsTab({
  hierarchy,
  search,
  onOpenQuotation,
  onLinkQuotation,
  onUnlinkQuotation,
  onUnlinkShop,
}: {
  hierarchy?: PlatformHierarchyData
  search: string
  onOpenQuotation: (id: string, laundryId?: string) => void
  onLinkQuotation: (quotationId: string | number, hotelId?: string, laundryId?: string, shopId?: string) => void
  onUnlinkQuotation: (quotationId: string | number, laundryId: string) => void
  onUnlinkShop: (quotationId: string | number, laundryId: string) => void
}) {
  const navigate = useNavigate()
  const rows = useMemo(() => buildQuotationOperationRows(hierarchy), [hierarchy])
  const [linkedFilter, setLinkedFilter] = useState<LinkedFilter>('all')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const counts = useMemo(
    () => ({
      total: rows.length,
      linked: rows.filter((row) => row.quotation.hotel_id || row.quotation.shop_id).length,
      unlinked: rows.filter((row) => !row.quotation.hotel_id && !row.quotation.shop_id).length,
      items: rows.reduce((sum, row) => sum + row.itemCount, 0),
    }),
    [rows],
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter((row) => {
      const linked = Boolean(row.quotation.hotel_id || row.quotation.shop_id)
      if (linkedFilter === 'linked' && !linked) return false
      if (linkedFilter === 'unlinked' && linked) return false
      if (!query) return true
      return [
        row.quotation.client_name,
        row.quotation.quotation_title,
        String(row.quotation.id),
        row.laundryName,
        row.hotel?.name,
        row.hotel?.hotel_code,
        row.shop?.name,
        row.shop?.shop_code,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    })
  }, [rows, linkedFilter, search])

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  function openOperations(row: QuotationOperationRow, kind: 'gate-passes' | 'bills' | 'monthly') {
    const hotel = row.hotel?.name ?? row.quotation.client_name
    if (kind === 'monthly') {
      navigate(`/monthly-operations?hotel=${encodeURIComponent(hotel)}`)
      return
    }
    navigate(`/${kind}?search=${encodeURIComponent(hotel)}`)
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Contracts', counts.total, 'across every tenant'],
          ['Linked', counts.linked, 'resolved to a hotel'],
          ['Unlinked', counts.unlinked, 'need a destination'],
          ['Line items', counts.items, 'price-list entries'],
        ].map(([label, value, hint]) => (
          <div key={String(label)} className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-3 shadow-xs">
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
            <p className="mt-0.5 text-[18px] font-bold tabular-nums text-[var(--text-primary)]">{value}</p>
            <p className="text-[11px] text-[var(--text-faint)]">{hint}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setLinkedFilter(filter.value)}
            aria-pressed={linkedFilter === filter.value}
            className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              linkedFilter === filter.value
                ? 'bg-[var(--brand)] text-white shadow-xs'
                : 'bg-[var(--surface-2)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]'
            }`}
          >
            {filter.label}
          </button>
        ))}
        <span className="text-[12px] text-[var(--text-muted)]">
          Showing {filtered.length} of {rows.length} contracts
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-10 text-center">
          <FileText size={28} className="mx-auto text-[var(--text-muted)] opacity-60" />
          <h3 className="mt-2 text-[14px] font-semibold text-[var(--text-primary)]">No contracts match</h3>
          <p className="mt-1 text-[12px] text-[var(--text-muted)]">Clear the search or switch the linked filter.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-1)] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[10.5px] uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-3 py-2.5 font-semibold">Contract</th>
                  <th className="px-3 py-2.5 font-semibold">Connection</th>
                  <th className="px-3 py-2.5 font-semibold">Tenant</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Items</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">Operations</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const isOpen = expanded.has(row.id)
                  const status = (row.quotation.status ?? 'draft').toLowerCase()
                  return (
                    <Fragment key={row.id}>
                      <tr className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-hover)]">
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => toggle(row.id)}
                            aria-expanded={isOpen}
                            className="flex min-w-0 items-center gap-2 text-left"
                          >
                            {isOpen ? <ChevronDown size={14} className="shrink-0" /> : <ChevronRight size={14} className="shrink-0" />}
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-[var(--text-primary)]">
                                {row.quotation.quotation_title || row.quotation.client_name}
                              </span>
                              <span className="block truncate text-[11px] text-[var(--text-faint)]">
                                {row.quotation.client_name} · <span className="font-mono">{String(row.quotation.id).slice(-8)}</span>
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex max-w-[260px] flex-wrap items-center gap-1.5">
                            <FileText size={13} className="shrink-0 text-[var(--brand-text)]" aria-hidden />
                            <Link2 size={11} className="shrink-0 text-[var(--text-faint)]" aria-hidden />
                            {row.quotation.hotel_id ? (
                              <>
                                <Hotel size={13} className="shrink-0 text-[var(--success-text)]" aria-hidden />
                                <span className="truncate text-[var(--text-secondary)]">{row.hotel?.name ?? row.quotation.hotel_id}</span>
                              </>
                            ) : null}
                            {row.quotation.shop_id ? (
                              <>
                                <Store size={13} className="shrink-0 text-[var(--info-text)]" aria-hidden />
                                <span className="truncate text-[var(--text-secondary)]">{row.shop?.name ?? row.quotation.shop_id}</span>
                              </>
                            ) : null}
                            {!row.quotation.hotel_id && !row.quotation.shop_id ? (
                              <span className="text-[var(--warning-text)]">Not linked to a hotel or shop</span>
                            ) : null}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <Building2 size={13} aria-hidden /> {row.laundryName}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                          {row.itemCount}
                          <span className="ml-1 text-[11px] text-[var(--text-faint)]">({row.pricedItemCount} priced)</span>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone={STATUS_TONE[status] ?? 'neutral'} dot>
                            {status.replaceAll('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-0.5">
                            <Button size="xs" variant="ghost" title={`Gate passes for ${row.hotel?.name ?? row.quotation.client_name}`} onClick={() => openOperations(row, 'gate-passes')}>
                              <ScanLine size={13} aria-hidden /> Gate passes
                            </Button>
                            <Button size="xs" variant="ghost" title="Bills for this hotel" onClick={() => openOperations(row, 'bills')}>
                              <ReceiptText size={13} aria-hidden /> Bills
                            </Button>
                            <Button size="xs" variant="ghost" title="Monthly operations for this hotel" onClick={() => openOperations(row, 'monthly')}>
                              <PackageOpen size={13} aria-hidden /> Monthly
                            </Button>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1">
                            <Button size="xs" variant="outline" onClick={() => onOpenQuotation(String(row.quotation.id), row.laundryId)}>
                              <ExternalLink size={12} aria-hidden /> Open
                            </Button>
                            <Button
                              size="xs"
                              variant="primary"
                              onClick={() => onLinkQuotation(row.quotation.id, undefined, row.laundryId)}
                              title="Link this contract to a hotel or shop"
                            >
                              <Link2 size={12} aria-hidden /> Link
                            </Button>
                            {row.quotation.hotel_id ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => onUnlinkQuotation(row.quotation.id, row.laundryId)}
                                title="Remove the hotel link"
                              >
                                <Unlink size={12} aria-hidden /> Hotel
                              </Button>
                            ) : null}
                            {row.quotation.shop_id ? (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => onUnlinkShop(row.quotation.id, row.laundryId)}
                                title="Remove the shop link"
                              >
                                <Unlink size={12} aria-hidden /> Shop
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]">
                          <td colSpan={7} className="px-4 py-3">
                            <div className="grid gap-4 lg:grid-cols-2">
                              <div className="min-w-0">
                                <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-faint)]">
                                  Price list
                                </p>
                                {(row.quotation.line_items ?? []).length === 0 ? (
                                  <p className="text-[12px] text-[var(--text-muted)]">This contract has no line items.</p>
                                ) : (
                                  <ul className="space-y-1">
                                    {(row.quotation.line_items ?? []).map((item) => (
                                      <li
                                        key={String(item.id)}
                                        className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1.5"
                                      >
                                        <span className="min-w-0">
                                          <span className="block truncate text-[12px] font-medium text-[var(--text-primary)]">
                                            {item.item_name}
                                          </span>
                                          {(item.specifications ?? []).length > 0 ? (
                                            <span className="block truncate text-[11px] text-[var(--text-faint)]">
                                              {(item.specifications ?? [])
                                                .map((spec) => `${spec.specification}${Number(spec.unit_price) > 0 ? ` · ${money(Number(spec.unit_price))}` : ''}`)
                                                .join(' / ')}
                                            </span>
                                          ) : null}
                                        </span>
                                        <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                                          {money(Number(item.unit_price) || 0)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-faint)]">
                                  Connections
                                </p>
                                <dl className="grid grid-cols-2 gap-1.5 text-[12px]">
                                  {[
                                    ['Tenant', row.laundryName || '—'],
                                    ['Hotel', row.hotel?.name ?? row.quotation.hotel_id ?? 'Not linked'],
                                    ['Hotel code', row.hotel?.hotel_code ?? '—'],
                                    ['Shop', row.shop?.name ?? row.quotation.shop_id ?? 'Not linked'],
                                    ['Shop code', row.shop?.shop_code ?? '—'],
                                    ['Contract id', String(row.quotation.id)],
                                    ['Status', (row.quotation.status ?? 'draft').replaceAll('_', ' ')],
                                    ['Items', `${row.itemCount} (${row.pricedItemCount} priced)`],
                                  ].map(([label, value]) => (
                                    <div key={label} className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1.5">
                                      <dt className="text-[10px] uppercase tracking-wide text-[var(--text-faint)]">{label}</dt>
                                      <dd className="truncate font-medium text-[var(--text-secondary)]" title={value}>{value}</dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            </div>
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
      )}
    </div>
  )
}
