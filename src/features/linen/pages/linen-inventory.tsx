import { useEffect, useState, useCallback } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLinens } from '../hooks/useLinen'
import { useTagPrintOptions } from '../hooks/useTagPrintOptions'
import { isPrinted, markPrintedBatch } from '../lib/printed-tags'
import { CUSTODY_FILTERS, CUSTODY_META, custodyOf } from '../lib/custody'
import {
 buildTagPrintHtml,
 openTagPrintWindow,
 qrSvgString,
 barcodeSvgString,
 type PrintableTag,
} from '../lib/tag-print'
import { LinenTagCompact } from '../components/linen-tag'
import {
 LINEN_STATUS_CONFIG, LINEN_CATEGORIES, LINEN_CONDITIONS,
 type LinenStatus,
} from '../../../types/linen'
import { Card, CardContent } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { Skeleton } from '../../../components/ui/skeleton'
import { ErrorState } from '../../../components/ui/error-state'
import { EmptyState } from '../../../components/ui/empty-state'
import { PageHeader } from '../../../components/ui/page-header'
import { Badge } from '../../../components/ui/badge'
import { FilterBar, FilterChip } from '../../../components/ui/filter-bar'
import { TagPrintDialog } from '../components/tag-print-dialog'
import { CheckCircle, Printer, Download, X, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { formatDate } from '../../../lib/utils'
import { formatDayMonthYear, todayISO } from '../../../lib/time'

export default function LinenInventory() {
 const navigate = useNavigate()
 const [searchParams, setSearchParams] = useSearchParams()
 const [search, setSearch] = useState('')
 const [debouncedSearch, setDebouncedSearch] = useState('')
 const [category, setCategory] = useState('')
 const [status, setStatus] = useState('')
 // The custody filter lives in the URL so dashboard links can open the
 // inventory already narrowed to one holder.
 const custodyParam = searchParams.get('custody') ?? ''
 const custody = (CUSTODY_FILTERS as readonly string[]).includes(custodyParam) ? custodyParam : ''
 const [condition, setCondition] = useState('')
 const [page, setPage] = useState(0)
 const perPage = 50
 const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
 const [printOpen, setPrintOpen] = useState(false)
 const { options: printOptions, setOptions: setPrintOptions, resolved: resolvedPrintOptions } = useTagPrintOptions()

 useEffect(() => {
 const t = setTimeout(() => { setDebouncedSearch(search); setPage(0) }, 350)
 return () => clearTimeout(t)
 }, [search])

 const { data, isLoading, isError } = useLinens({
 search: debouncedSearch || undefined,
 category: category || undefined,
 status: status || undefined,
 custody: custody || undefined,
 condition: condition || undefined,
 skip: page * perPage,
 limit: perPage,
 // The inventory is the record of what exists on the server. A persisted
 // cache may predate a batch generated in another tab or before a reload,
 // so always revalidate when the page opens.
 }, { refetchOnMount: 'always' })

 const totalPages = data ? Math.ceil(data.total / perPage) : 0
 const hasFilters = Boolean(debouncedSearch || category || status || custody || condition)

 const applyCustody = (next: string) => {
 setPage(0)
 setSelectedIds(new Set())
 const params = new URLSearchParams(searchParams)
 if (next) params.set('custody', next)
 else params.delete('custody')
 setSearchParams(params, { replace: true })
 }

 const clearFilters = () => {
 setSearch('')
 setDebouncedSearch('')
 setCategory('')
 setStatus('')
 setCondition('')
 setPage(0)
 setSelectedIds(new Set())
 const params = new URLSearchParams(searchParams)
 params.delete('custody')
 setSearchParams(params, { replace: true })
 }

 const toggleSelect = useCallback((linenId: string) => {
 setSelectedIds(prev => {
 const next = new Set(prev)
 if (next.has(linenId)) next.delete(linenId)
 else next.add(linenId)
 return next
 })
 }, [])

 const toggleSelectAll = useCallback(() => {
 setSelectedIds(prev => {
 const allOn = (data?.items ?? []).every(l => prev.has(l.linen_id))
 const next = new Set(prev)
 for (const l of data?.items ?? []) {
 if (allOn) next.delete(l.linen_id)
 else next.add(l.linen_id)
 }
 return next
 })
 }, [data])

 const clearSelection = useCallback(() => setSelectedIds(new Set()), [])

 const selectedItems = (data?.items ?? []).filter(l => selectedIds.has(l.linen_id))

 const handlePrintSelected = useCallback(() => {
 const items = selectedItems
 if (!items.length) return
 const printable: PrintableTag[] = items.map(l => ({
 linen_id: l.linen_id,
 qrSvg: qrSvgString(l.linen_id, resolvedPrintOptions.qrSize),
 barcodeSvg: barcodeSvgString(l.linen_id, 30),
 hotel_name: l.client_name,
 }))
 openTagPrintWindow(buildTagPrintHtml(
 printable,
 `Printed ${formatDayMonthYear(todayISO())}`,
 `${items[0]?.client_name || 'Love Laundry'} — Linen Tags`,
 printOptions,
 ))
 markPrintedBatch(printable)
 }, [selectedItems, printOptions, resolvedPrintOptions])

 const handleExport = () => {
 if (!data?.items?.length) return
 const headers = ['Linen ID', 'Category', 'Item Type', 'Client', 'Status', 'Condition', 'Wash Count', 'Last Scan']
 const rows = data.items.map(l => [
 l.linen_id, l.category, l.item_type, l.client_name, l.status, l.condition, String(l.wash_count), l.last_scanned_date || ''
 ])
 const csv = [headers, ...rows].map(r => r.map(c => `"${c}"`).join(',')).join('\n')
 const blob = new Blob([csv], { type: 'text/csv' })
 const url = URL.createObjectURL(blob)
 const a = document.createElement('a'); a.href = url; a.download = `linen-inventory-${todayISO()}.csv`; a.click()
 URL.revokeObjectURL(url)
 }

 const allPageSelected = (data?.items ?? []).length > 0 && (data?.items ?? []).every(l => selectedIds.has(l.linen_id))

 return (
 <div className="space-y-5">
 <PageHeader
 title="Linen Inventory"
 subtitle={`${data?.total ?? 0} total items`}
 breadcrumb={[{ label: 'Linen' }, { label: 'Inventory' }]}
 actions={
 <div className="flex gap-2">
 <Link to="/linen/scanner"><Button variant="outline" size="sm">Scan</Button></Link>
 <Link to="/linen/tags"><Button variant="outline" size="sm">Generate Tags</Button></Link>
 <Button variant="outline" size="sm" onClick={handleExport} disabled={!data?.items?.length}><Download size={14} className="mr-1" />Export</Button>
 </div>
 }
 />

 {selectedItems.length > 0 && (
 <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
 <p className="text-sm text-[var(--text-secondary)]">{selectedItems.length} item(s) selected for tag printing</p>
 <div className="flex gap-2">
 <Button onClick={() => setPrintOpen(true)}>
 <Printer size={14} className="mr-1" /> Print selected ({selectedItems.length})
 </Button>
 <Button variant="outline" size="sm" onClick={clearSelection}>Clear</Button>
 </div>
 </div>
 )}

 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-4">
 <div className="flex flex-wrap gap-3">
 <div className="relative flex-1 min-w-[200px]">
 <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <input
 value={search}
 onChange={e => setSearch(e.target.value)}
 placeholder="Search linen ID, type, client..."
 className="w-full min-h-10 pl-9 pr-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors"
 />
 </div>
 <select value={category} onChange={e => { setCategory(e.target.value); setPage(0); setSelectedIds(new Set()) }}
 className="min-h-10 px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors">
 <option value="">All Categories</option>
 {LINEN_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
 </select>
 <select value={status} onChange={e => { setStatus(e.target.value); setPage(0); setSelectedIds(new Set()) }}
 className="min-h-10 px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors">
 <option value="">All Statuses</option>
 {(Object.keys(LINEN_STATUS_CONFIG) as LinenStatus[]).map(s => (
 <option key={s} value={s}>{LINEN_STATUS_CONFIG[s].label}</option>
 ))}
 </select>
 <select value={condition} onChange={e => { setCondition(e.target.value); setPage(0); setSelectedIds(new Set()) }}
 className="min-h-10 px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors">
 <option value="">All Conditions</option>
 {LINEN_CONDITIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
 </select>
 {hasFilters && (
 <Button variant="ghost" size="sm" onClick={clearFilters} className="text-[var(--text-muted)] hover:text-[var(--danger-text)]">
 <X size={14} className="mr-1" />Clear
 </Button>
 )}
 </div>
 <div className="mt-3">
 <FilterBar>
 <FilterChip label="All custody" active={!custody} onClick={() => applyCustody('')} />
 {CUSTODY_FILTERS.map(key => (
 <FilterChip
 key={key}
 label={CUSTODY_META[key].label}
 active={custody === key}
 onClick={() => applyCustody(custody === key ? '' : key)}
 />
 ))}
 </FilterBar>
 </div>
 </CardContent>
 </Card>

 {/* Table */}
 {isLoading ? (
 <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
 ) : isError ? <ErrorState /> : !data?.items?.length ? (
 <EmptyState title="No linen found" description="Try adjusting your filters or generate new linen tags." />
 ) : (
 <>
 {/* Wide screens keep the dense ledger; its own container scrolls. */}
 <Card className="hidden border border-[var(--border)] shadow-sm overflow-hidden sm:block">
 <div className="overflow-x-auto">
 <table className="w-full text-sm">
 <thead>
 <tr className="border-b border-[var(--border)] bg-[var(--surface)]">
 <th className="px-4 py-3">
 <input
 type="checkbox"
 className="h-10 w-10 cursor-pointer accent-[var(--brand)]"
 checked={allPageSelected}
 onChange={toggleSelectAll}
 aria-label="Select all linen items"
 />
 </th>
 {['Linen ID', 'Type', 'Client', 'Status', 'Custody', 'Condition', 'Washes', 'Last Scan', ''].map(h => (
 <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide whitespace-nowrap">{h}</th>
 ))}
 </tr>
 </thead>
 <tbody>
 {data.items.map(linen => {
 const stCfg = LINEN_STATUS_CONFIG[linen.status as LinenStatus] ?? { label: linen.status, color: 'var(--text-muted)', bg: 'var(--surface-3)' }
 const custody = CUSTODY_META[custodyOf(linen.status)]
 return (
 <tr
 key={linen.id}
 onClick={() => navigate(`/linen/${linen.id}`)}
 className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
 >
 <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
 <input
 type="checkbox"
 checked={selectedIds.has(linen.linen_id)}
 onChange={() => toggleSelect(linen.linen_id)}
 className="h-10 w-10 cursor-pointer accent-[var(--brand)]"
 aria-label={`Select linen ${linen.linen_id}`}
 />
 </td>
 <td className="max-w-[220px] px-4 py-3">
 <div className="flex items-center gap-2">
 <LinenTagCompact code={linen.linen_id} />
 {isPrinted(linen.linen_id) ? (
 <Badge tone="success" size="sm">
 <CheckCircle size={12} /> Printed
 </Badge>
 ) : null}
 </div>
 </td>
 <td className="px-4 py-3 text-[var(--text-secondary)]">{linen.item_type}</td>
 <td className="px-4 py-3 text-[var(--text-secondary)]">{linen.client_name}</td>
 <td className="px-4 py-3">
 <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ backgroundColor: stCfg.bg, color: stCfg.color }}>
 <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: stCfg.color }} />
 {stCfg.label}
 </span>
 </td>
 <td className="px-4 py-3">
 <Badge tone={custody.tone} dot>{custody.label}</Badge>
 </td>
 <td className="px-4 py-3 text-[var(--text-secondary)]">{linen.condition}</td>
 <td className="px-4 py-3 text-[var(--text-secondary)] text-center">{linen.wash_count}</td>
 <td className="px-4 py-3 text-[var(--text-muted)] text-xs">{linen.last_scanned_date ? formatDate(linen.last_scanned_date) : '—'}</td>
 <td className="px-4 py-3">
 <Link to={`/linen/${linen.id}`} onClick={e => e.stopPropagation()} className="text-[var(--danger-text)] hover:underline text-xs font-semibold">View</Link>
 </td>
 </tr>
 )
 })}
 </tbody>
 </table>
 </div>
 </Card>

 {/* Phones get the same data as wrapped cards — no sideways scrolling. */}
 <div className="space-y-2 sm:hidden">
 {data.items.map(linen => {
 const stCfg = LINEN_STATUS_CONFIG[linen.status as LinenStatus] ?? { label: linen.status, color: 'var(--text-muted)', bg: 'var(--surface-3)' }
 const custody = CUSTODY_META[custodyOf(linen.status)]
 return (
 <Link
 key={linen.id}
 data-linen-card="inventory"
 data-href
 to={`/linen/${linen.id}`}
 className="block min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 hover:bg-[var(--surface-hover)] transition-colors"
 >
 <div className="flex flex-wrap items-center gap-2">
 <LinenTagCompact code={linen.linen_id} />
 <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ backgroundColor: stCfg.bg, color: stCfg.color }}>
 <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: stCfg.color }} />
 {stCfg.label}
 </span>
 <Badge tone={custody.tone} dot>{custody.label}</Badge>
 </div>
 <div className="mt-2 grid gap-1 text-xs text-[var(--text-secondary)]">
 <p className="break-words"><span className="text-[var(--text-muted)]">Type: </span>{linen.item_type}</p>
 <p className="break-words"><span className="text-[var(--text-muted)]">Client: </span>{linen.client_name}</p>
 <p className="break-words"><span className="text-[var(--text-muted)]">Condition: </span>{linen.condition} · <span className="text-[var(--text-muted)]">Washes: </span>{linen.wash_count}</p>
 <p className="break-words text-[var(--text-muted)]">Last scan: {linen.last_scanned_date ? formatDate(linen.last_scanned_date) : '—'}</p>
 </div>
 </Link>
 )
 })}
 </div>
 </>
 )}

 {/* Pagination */}
 {totalPages > 1 && (
 <div className="flex items-center justify-between">
 <p className="text-xs text-[var(--text-muted)]">Page {page + 1} of {totalPages}</p>
 <div className="flex gap-2">
 <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft size={14} /></Button>
 <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}><ChevronRight size={14} /></Button>
 </div>
 </div>
 )}

 <TagPrintDialog
 open={printOpen}
 onOpenChange={setPrintOpen}
 options={printOptions}
 onOptionsChange={setPrintOptions}
 count={selectedItems.length}
 onPrint={handlePrintSelected}
 disabled={selectedItems.length === 0}
 />
 </div>
 )
}
