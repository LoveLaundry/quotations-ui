import { useState, useMemo, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
 ShieldCheck, Building2 as Buildings, Hotel, Store, Users, FileText,
 Search, X, Link2, CheckCircle2, AlertCircle, RefreshCw,
 Layers, Network, LayoutGrid,
} from 'lucide-react'
import { PageHeader } from '../../../components/ui/page-header'
import { StatCard } from '../../../components/ui/stat-card'
import { Button } from '../../../components/ui/button'
import {
 Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '../../../components/ui/dialog'
import {
 hierarchyService,
 type HierarchyLaundry,
 type PlatformHierarchyData,
} from '../services/hierarchy.service'
import { quotationService } from '../../quotations/services/quotation.service'
import { useAuth } from '../../../context/AuthContext'
import type { Quotation } from '../../../types/quotation'
import HierarchyTree, { type HierarchyInspectPayload } from '../components/hierarchy-tree'
import { QuotationOperationsTab } from '../components/quotation-operations-tab'
import {
 CATEGORY_ORDER,
 ROOT_NODE_KEY,
 categoryNodeKey,
 laundryNodeKey,
} from '../lib/platform-tree'

type ViewMode = 'tree' | 'cluster' | 'quotations'
type FilterType = 'all' | 'laundries' | 'hotels' | 'shops' | 'users' | 'quotations' | 'unlinked'

export default function PlatformHierarchyPage() {
 const qc = useQueryClient()
 const navigate = useNavigate()
 const [searchParams] = useSearchParams()
 const { enterSupport } = useAuth()

 const [search, setSearch] = useState('')
 const [viewMode, setViewMode] = useState<ViewMode>(() => {
 const requested = searchParams.get('view')
 return requested === 'quotations' || requested === 'cluster' || requested === 'tree' ? requested : 'tree'
 })
 const [filterType, setFilterType] = useState<FilterType>('all')
 const [selectedLaundryFilter, setSelectedLaundryFilter] = useState<string>('all')

 // Expanded/collapsed branches tracking
 const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
 [ROOT_NODE_KEY]: true,
 })
 const [selectedKey, setSelectedKey] = useState<string | null>(ROOT_NODE_KEY)

 // Inspector slide-over state
 const [inspectedNode, setInspectedNode] = useState<HierarchyInspectPayload | null>(null)

 // Link Quotation Modal state
 const [linkModalOpen, setLinkModalOpen] = useState(false)
 const [selectedQuotationId, setSelectedQuotationId] = useState<string>('')
 const [selectedHotelId, setSelectedHotelId] = useState<string>('')
 const [selectedShopId, setSelectedShopId] = useState<string>('')
 const [targetLaundryId, setTargetLaundryId] = useState<string>('')
 const [linkTargetKind, setLinkTargetKind] = useState<'hotel' | 'shop' | 'laundry'>('hotel')

 // Fetch full platform hierarchy
 const {
 data: hierarchy,
 isLoading,
 isRefetching,
 refetch,
 } = useQuery<PlatformHierarchyData>({
 queryKey: ['platform-hierarchy'],
 queryFn: () => hierarchyService.getHierarchy(),
 staleTime: 30_000,
 })

 // Auto-expand all laundries by default once loaded
 useEffect(() => {
 if (hierarchy?.laundries) {
 const initial: Record<string, boolean> = { [ROOT_NODE_KEY]: true }
 hierarchy.laundries.forEach((l) => {
 initial[laundryNodeKey(l.laundry_id)] = true
 CATEGORY_ORDER.forEach((category) => {
 initial[categoryNodeKey(l.laundry_id, category)] = category !== 'users'
 })
 })
 setExpandedNodes((prev) => ({ ...initial, ...prev }))
 }
 }, [hierarchy])

 // Open link modal if passed in query param
 useEffect(() => {
 const quoteParam = searchParams.get('link_quote')
 const hotelParam = searchParams.get('hotel')
 if (quoteParam) {
 setSelectedQuotationId(quoteParam)
 if (hotelParam) setSelectedHotelId(hotelParam)
 setLinkModalOpen(true)
 }
 }, [searchParams])

 const toggleNode = (nodeKey: string) => {
 setExpandedNodes((prev) => ({ ...prev, [nodeKey]: !prev[nodeKey] }))
 }

 const expandAll = () => {
 if (!hierarchy?.laundries) return
 const all: Record<string, boolean> = { [ROOT_NODE_KEY]: true }
 hierarchy.laundries.forEach((l) => {
 all[laundryNodeKey(l.laundry_id)] = true
 CATEGORY_ORDER.forEach((category) => {
 all[categoryNodeKey(l.laundry_id, category)] = true
 })
 })
 setExpandedNodes(all)
 }

 const collapseAll = () => {
 setExpandedNodes({ [ROOT_NODE_KEY]: true })
 setSelectedKey(ROOT_NODE_KEY)
 }

 // Mutation to link / unlink a quotation
 const linkMutation = useMutation({
 mutationFn: async ({
 quotationId,
 hotelId,
 shopId,
 laundryId,
 kind,
 }: {
 quotationId: string | number
 hotelId: string | null
 shopId?: string | null
 laundryId?: string
 kind?: 'hotel' | 'shop' | 'laundry'
 }) => {
 const target = kind ?? linkTargetKind
 if (target === 'laundry') {
 return quotationService.linkLaundry(String(quotationId), String(laundryId))
 }
 if (target === 'shop') {
 return quotationService.linkShop(quotationId, shopId ?? null, laundryId)
 }
 return quotationService.linkHotel(quotationId, hotelId, laundryId)
 },
 onSuccess: (updated, variables) => {
 const target = variables.kind ?? linkTargetKind
 toast.success(
 target === 'laundry'
 ? `Quotation assigned to laundry: ${updated.client_name}`
 : target === 'shop'
 ? updated.shop_id
 ? `Quotation linked to shop: ${updated.client_name}`
 : 'Quotation unlinked from shop'
 : updated.hotel_id
 ? `Quotation linked to hotel: ${updated.client_name}`
 : 'Quotation unlinked from hotel',
 )
 void qc.invalidateQueries({ queryKey: ['platform-hierarchy'] })
 void qc.invalidateQueries({ queryKey: ['quotations'] })
 void qc.invalidateQueries({ queryKey: ['registry', 'hotels'] })
 void qc.invalidateQueries({ queryKey: ['registry', 'shops'] })
 setLinkModalOpen(false)
 setSelectedQuotationId('')
 setSelectedHotelId('')
 setSelectedShopId('')
 setLinkTargetKind('hotel')
 },
 onError: (err: Error) => {
 toast.error(err.message || 'Failed to update quotation link')
 },
 })

 const openLinkDialog = (quoteId?: string | number, hotelId?: string, laundryId?: string, shopId?: string) => {
 if (quoteId) setSelectedQuotationId(String(quoteId))
 if (hotelId) {
 setSelectedHotelId(hotelId)
 setLinkTargetKind('hotel')
 }
 if (shopId) {
 setSelectedShopId(shopId)
 setLinkTargetKind('shop')
 }

 // The tenant context comes from the tree node, never from a laundry login.
 // When a link is opened from a generic action, infer it from the selected
 // contract or hotel so a platform admin cannot accidentally cross tenants.
 if (laundryId) {
 setTargetLaundryId(laundryId)
 } else if (hierarchy) {
 const owner = quoteId
 ? hierarchy.laundries.find((l) =>
 l.quotations.some((q) => String(q.id) === String(quoteId)),
 )
 : hotelId
 ? hierarchy.laundries.find((l) =>
 l.hotels.some((h) => h.hotel_id === hotelId),
 )
 : undefined
 if (owner) setTargetLaundryId(owner.laundry_id)
 }
 setLinkModalOpen(true)
 }

 // Query-param links can arrive before the hierarchy finishes loading.
 useEffect(() => {
 if (!linkModalOpen || targetLaundryId || !hierarchy) return
 const owner = selectedQuotationId
 ? hierarchy.laundries.find((l) =>
 l.quotations.some((q) => String(q.id) === String(selectedQuotationId)),
 )
 : selectedHotelId
 ? hierarchy.laundries.find((l) =>
 l.hotels.some((h) => h.hotel_id === selectedHotelId),
 )
 : selectedShopId
 ? hierarchy.laundries.find((l) =>
 l.shops.some((s) => s.shop_id === selectedShopId),
 )
 : undefined
 if (owner) setTargetLaundryId(owner.laundry_id)
 }, [hierarchy, linkModalOpen, selectedHotelId, selectedShopId, selectedQuotationId, targetLaundryId])

 // Filtered Laundries and children based on search and filters
 const filteredData = useMemo(() => {
 if (!hierarchy) return null
 const q = search.trim().toLowerCase()

 let laundries = hierarchy.laundries
 if (selectedLaundryFilter !== 'all') {
 laundries = laundries.filter((l) => l.laundry_id === selectedLaundryFilter)
 }

 if (!q && filterType === 'all') {
 return { ...hierarchy, laundries }
 }

 const matchedLaundries: HierarchyLaundry[] = []

 laundries.forEach((l) => {
 const matchL =
 l.name.toLowerCase().includes(q) ||
 l.laundry_id.toLowerCase().includes(q) ||
 (l.location || '').toLowerCase().includes(q)

 let hotels = l.hotels
 let shops = l.shops
 let users = l.assigned_users
 let quotations = l.quotations

 if (filterType === 'unlinked') {
 hotels = hotels.filter((h) => h.linked_quotations.length === 0)
 quotations = quotations.filter((qt) => !qt.hotel_id && !qt.shop_id)
 shops = []
 users = []
 } else if (filterType === 'hotels') {
 shops = []
 users = []
 quotations = []
 } else if (filterType === 'shops') {
 hotels = []
 users = []
 quotations = []
 } else if (filterType === 'users') {
 hotels = []
 shops = []
 quotations = []
 } else if (filterType === 'quotations') {
 hotels = []
 shops = []
 users = []
 }

 if (q) {
 hotels = hotels.filter(
 (h) =>
 h.name.toLowerCase().includes(q) ||
 h.hotel_id.toLowerCase().includes(q) ||
 (h.hotel_code || '').toLowerCase().includes(q) ||
 (h.location || '').toLowerCase().includes(q) ||
 h.linked_quotations.some((lq) => (lq.quotation_title || '').toLowerCase().includes(q)),
 )
 shops = shops.filter(
 (s) =>
 s.name.toLowerCase().includes(q) ||
 s.shop_id.toLowerCase().includes(q) ||
 (s.shop_code || '').toLowerCase().includes(q) ||
 (s.location || '').toLowerCase().includes(q),
 )
 users = users.filter(
 (u) =>
 u.user_name.toLowerCase().includes(q) ||
 u.auth_id.toLowerCase().includes(q) ||
 (u.email || '').toLowerCase().includes(q) ||
 u.role_id.toLowerCase().includes(q),
 )
 quotations = quotations.filter(
 (qt) =>
 qt.client_name.toLowerCase().includes(q) ||
 (qt.quotation_title || '').toLowerCase().includes(q) ||
 String(qt.id).toLowerCase().includes(q) ||
 (qt.hotel_id || '').toLowerCase().includes(q),
 )
 }

 if (matchL || hotels.length > 0 || shops.length > 0 || users.length > 0 || quotations.length > 0) {
 matchedLaundries.push({
 ...l,
 hotels,
 shops,
 assigned_users: users,
 quotations,
 })
 }
 })

 return {
 ...hierarchy,
 laundries: matchedLaundries,
 }
 }, [hierarchy, search, filterType, selectedLaundryFilter])

 // Search and filtering should never hide a match behind a collapsed branch.
 useEffect(() => {
 if (!filteredData) return
 if (!search.trim() && filterType === 'all' && selectedLaundryFilter === 'all') return
 setExpandedNodes((prev) => {
 const next: Record<string, boolean> = { ...prev, [ROOT_NODE_KEY]: true }
 filteredData.laundries.forEach((l) => {
 next[laundryNodeKey(l.laundry_id)] = true
 CATEGORY_ORDER.forEach((category) => {
 const count =
 category === 'hotels'
 ? l.hotels.length
 : category === 'quotations'
 ? l.quotations.length
 : category === 'shops'
 ? l.shops.length
 : l.assigned_users.length
 if (count > 0) next[categoryNodeKey(l.laundry_id, category)] = true
 })
 })
 return next
 })
 }, [filteredData, search, filterType, selectedLaundryFilter])

 // All available hotels for linking dropdown
 const allHotelsList = useMemo(() => {
 if (!hierarchy?.laundries) return []
 return hierarchy.laundries.flatMap((l) =>
 l.hotels.map((h) => ({
 ...h,
 laundry_name: l.name,
 laundry_id: l.laundry_id,
 })),
 )
 }, [hierarchy])

 // All available shops for linking dropdown
 const allShopsList = useMemo(() => {
 if (!hierarchy?.laundries) return []
 return hierarchy.laundries.flatMap((l) =>
 l.shops.map((s) => ({
 ...s,
 laundry_name: l.name,
 laundry_id: l.laundry_id,
 })),
 )
 }, [hierarchy])

 // All available quotations for linking dropdown
 const allQuotationsList = useMemo(() => {
 if (!hierarchy?.laundries) return []
 const list: Array<Quotation & { laundry_id: string; laundry_name: string }> = []
 hierarchy.laundries.forEach((l) => {
 l.quotations.forEach((q) => {
 list.push({ ...q, laundry_id: l.laundry_id, laundry_name: l.name })
 })
 })
 return list
 }, [hierarchy])

 // Linking stays inside one tenant. The platform admin selects (or inherits)
 // the owning laundry, then only that tenant's contracts and hotels are
 // offered — no laundry login or support-entry switch is needed.
 const linkQuotations = useMemo(
 () =>
 targetLaundryId
 ? allQuotationsList.filter((q) => q.laundry_id === targetLaundryId)
 : allQuotationsList,
 [allQuotationsList, targetLaundryId],
 )
 const linkHotels = useMemo(
 () =>
 targetLaundryId
 ? allHotelsList.filter((h) => h.laundry_id === targetLaundryId)
 : allHotelsList,
 [allHotelsList, targetLaundryId],
 )
 const linkShops = useMemo(
 () =>
 targetLaundryId
 ? allShopsList.filter((s) => s.laundry_id === targetLaundryId)
 : allShopsList,
 [allShopsList, targetLaundryId],
 )
 const selectedLinkQuotation = linkQuotations.find((q) => String(q.id) === selectedQuotationId)
 const selectedLinkHotel = linkHotels.find((h) => h.hotel_id === selectedHotelId)
 const selectedLinkShop = linkShops.find((s) => s.shop_id === selectedShopId)

 return (
 <div className="platform-page hierarchy-page min-w-0 max-w-full space-y-6 pb-16">
 {/* ── Page Header ────────────────────────────────────────────────────────── */}
 <PageHeader
 eyebrow="Network Topology & Live Hierarchy"
 title="Platform Connections & Hierarchy"
 subtitle="Platform Admin → Laundries → Hotels, Shops, Users & Quotation Contracts. Link rate cards directly from the tree — no tenant login required."
 actions={
 <div className="flex flex-wrap items-center gap-2">
 <Button
 variant="outline"
 size="sm"
 onClick={() => refetch()}
 disabled={isRefetching}
 className="gap-1.5"
 >
 <RefreshCw size={13} className={isRefetching ? 'animate-spin' : ''} />
 Refresh
 </Button>
 <Button
 variant="outline"
 size="sm"
 onClick={expandAll}
 className="gap-1.5"
 >
 <Layers size={13} />
 Expand All
 </Button>
 <Button
 variant="outline"
 size="sm"
 onClick={collapseAll}
 className="gap-1.5"
 >
 Collapse
 </Button>
 <Button
 variant="primary"
 size="sm"
 onClick={() => openLinkDialog()}
 className="gap-1.5 shadow-sm"
 >
 <Link2 size={14} />
 Link Quotation
 </Button>
 </div>
 }
 />

 {/* ── Stats Summary Bar ─────────────────────────────────────────────────── */}
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
 <StatCard
 label="Laundries"
 value={hierarchy?.stats.total_laundries ?? '—'}
 icon={<Buildings />}
 tone="brand"
 description={`${hierarchy?.stats.active_laundries ?? 0} active tenants`}
 />
 <StatCard
 label="Hotels"
 value={hierarchy?.stats.total_hotels ?? '—'}
 icon={<Hotel />}
 tone="success"
 description="Connected hotels"
 />
 <StatCard
 label="Shops"
 value={hierarchy?.stats.total_shops ?? '—'}
 icon={<Store />}
 tone="warning"
 description="Connected shops"
 />
 <StatCard
 label="Users"
 value={hierarchy?.stats.total_users ?? '—'}
 icon={<Users />}
 tone="info"
 description="Platform accounts"
 />
 <StatCard
 label="Linked Quotes"
 value={hierarchy?.stats.linked_quotations ?? '—'}
 icon={<CheckCircle2 />}
 tone="success"
 description="Contract rate cards"
 />
 <StatCard
 label="Unlinked Quotes"
 value={hierarchy?.stats.unlinked_quotations ?? 0}
 icon={<AlertCircle />}
 tone={hierarchy?.stats.unlinked_quotations ? 'warning' : 'neutral'}
 description="Needs hotel linkage"
 />
 </div>

 {/* ── Filter & Search Controls ──────────────────────────────────────────── */}
 <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-3.5 shadow-xs">
 <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
 {/* Search Input */}
 <div className="relative min-w-0 w-full flex-1 md:min-w-[220px]">
 <Search
 size={15}
 className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
 />
 <input
 type="text"
 placeholder="Search laundry, hotel, user, shop, or quotation contract..."
 value={search}
 onChange={(e) => setSearch(e.target.value)}
 className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-9 pr-8 text-[13px] text-[var(--text-primary)] placeholder-[var(--text-muted)] transition-all focus:border-[var(--brand)] focus:outline-hidden"
 />
 {search && (
 <button
 type="button"
 onClick={() => setSearch('')}
 className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
 >
 <X size={14} />
 </button>
 )}
 </div>

 {/* Tenant filter — the same state the tree already honoured. */}
 <select
 aria-label="Filter by laundry tenant"
 value={selectedLaundryFilter}
 onChange={(e) => setSelectedLaundryFilter(e.target.value)}
 className="w-full shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-hidden md:w-auto"
 >
 <option value="all">All laundry tenants</option>
 {hierarchy?.laundries.map((l) => (
 <option key={l.id} value={l.laundry_id}>
 {l.name}
 </option>
 ))}
 </select>

 {/* Type Filter Chips */}
 <div className="flex flex-wrap items-center gap-1.5">
 {(
 [
 { id: 'all', label: 'All Entities' },
 { id: 'laundries', label: 'Laundries' },
 { id: 'hotels', label: 'Hotels' },
 { id: 'quotations', label: 'Quotations' },
 { id: 'unlinked', label: '⚠️ Unlinked Only' },
 { id: 'shops', label: 'Shops' },
 { id: 'users', label: 'Staff' },
 ] as const
 ).map((chip) => (
 <button
 key={chip.id}
 type="button"
 onClick={() => setFilterType(chip.id)}
 className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
 filterType === chip.id
 ? 'bg-[var(--brand)] text-white shadow-xs'
 : 'bg-[var(--surface-2)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]'
 }`}
 >
 {chip.label}
 </button>
 ))}
 </div>

 {/* View Mode Switcher */}
 <div className="flex shrink-0 items-center whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
 <button
 type="button"
 onClick={() => setViewMode('tree')}
 title="Hierarchical Tree View"
 className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
 viewMode === 'tree'
 ? 'bg-[var(--surface-1)] text-[var(--text-primary)] shadow-xs'
 : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 <Network size={13} /> Tree
 </button>
 <button
 type="button"
 onClick={() => setViewMode('cluster')}
 title="Cluster Cards View"
 className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
 viewMode === 'cluster'
 ? 'bg-[var(--surface-1)] text-[var(--text-primary)] shadow-xs'
 : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 <LayoutGrid size={13} /> Clusters
 </button>
 <button
 type="button"
 onClick={() => setViewMode('quotations')}
 title="Quotation contracts and their connections"
 className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-all ${
 viewMode === 'quotations'
 ? 'bg-[var(--surface-1)] text-[var(--text-primary)] shadow-xs'
 : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 <FileText size={13} /> Quotations
 </button>
 </div>
 </div>
 </div>

 {/* ── Main Tree Canvas ───────────────────────────────────────────────────── */}
 {isLoading ? (
 <div className="flex min-h-[340px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-1)] p-12 text-center">
 <div className="space-y-3">
 <RefreshCw size={28} className="mx-auto animate-spin text-[var(--brand)]" />
 <p className="text-[14px] font-medium text-[var(--text-primary)]">
 Mapping Platform Network Connections…
 </p>
 <p className="text-[12px] text-[var(--text-muted)]">
 Connecting laundries, hotels, quotations, shops, and user memberships.
 </p>
 </div>
 </div>
 ) : viewMode === 'quotations' ? (
 <QuotationOperationsTab
 hierarchy={hierarchy}
 search={search}
 onOpenQuotation={(id, laundryId) => navigate(`/quotations/${id}${laundryId ? `?laundry_id=${encodeURIComponent(laundryId)}` : ''}`)}
 onLinkQuotation={(quotationId, hotelId, laundryId) => openLinkDialog(quotationId, hotelId, laundryId)}
 onUnlinkQuotation={(quotationId, laundryId) =>
 linkMutation.mutate({ quotationId, hotelId: null, laundryId, kind: 'hotel' })
 }
 onUnlinkShop={(quotationId, laundryId) =>
 linkMutation.mutate({ quotationId, hotelId: null, shopId: null, laundryId, kind: 'shop' })
 }
 />
 ) : !filteredData?.laundries.length ? (
 <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-12 text-center">
 <ShieldCheck size={36} className="mx-auto text-[var(--text-muted)] opacity-60" />
 <h3 className="mt-3 text-[15px] font-semibold text-[var(--text-primary)]">
 No matching connections found
 </h3>
 <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
 Try adjusting your search query or filter criteria.
 </p>
 <Button
 variant="outline"
 size="sm"
 onClick={() => {
 setSearch('')
 setFilterType('all')
 setSelectedLaundryFilter('all')
 setSelectedKey(ROOT_NODE_KEY)
 }}
 className="mt-4"
 >
 Clear Filters
 </Button>
 </div>
 ) : (
 <HierarchyTree
 data={filteredData}
 expandedNodes={expandedNodes}
 selectedKey={selectedKey}
 searchQuery={search}
 compact={viewMode === 'cluster'}
 onToggle={toggleNode}
 onSelect={setSelectedKey}
 onInspect={setInspectedNode}
 onLink={openLinkDialog}
 onUnlink={(quotationId, laundryId) =>
 linkMutation.mutate({ quotationId, hotelId: null, laundryId, kind: 'hotel' })
 }
 onUnlinkShop={(quotationId, laundryId) =>
 linkMutation.mutate({ quotationId, hotelId: null, shopId: null, laundryId, kind: 'shop' })
 }
 onSupportEntry={(laundryId) =>
 enterSupport({
 token: '',
 laundry_id: laundryId,
 role: 'ADMIN',
 } as any)
 }
 />
 )}

 {/* ── Link Quotation Modal ──────────────────────────────────────────────── */}
 <Dialog open={linkModalOpen} onOpenChange={(open) => {
 setLinkModalOpen(open)
 if (!open) {
 setLinkTargetKind('hotel')
 setSelectedHotelId('')
 setSelectedShopId('')
 }
 }}>
 <DialogContent className="max-w-md">
 <DialogHeader>
 <DialogTitle className="flex items-center gap-2">
 <Link2 size={18} className="text-[var(--brand)]" />
 Link Quotation Contract
 </DialogTitle>
 </DialogHeader>

 <DialogBody className="space-y-4">
 <div className="flex items-start gap-2.5 rounded-lg border border-[var(--brand)]/25 bg-[var(--brand)]/5 p-3">
 <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--brand)]" />
 <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
 Platform-admin action. The tenant is named explicitly and the link is audited — <strong className="font-semibold text-[var(--text-primary)]">no laundry login or support-entry switch is required</strong>. Existing contract details are never rewritten.
 </p>
 </div>

 {/* Tenant context */}
 <div className="space-y-1.5">
 <label className="text-[12px] font-medium text-[var(--text-primary)]">
 Owning Laundry <span className="text-[var(--danger-text)]">*</span>
 </label>
 <select
 value={targetLaundryId}
 onChange={(e) => {
 setTargetLaundryId(e.target.value)
 setSelectedQuotationId('')
 setSelectedHotelId('')
 setSelectedShopId('')
 }}
 className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-hidden"
 >
 <option value="">-- Choose Laundry Tenant --</option>
 {hierarchy?.laundries.map((l) => (
 <option key={l.id} value={l.laundry_id}>
 {l.name} ({l.laundry_id})
 </option>
 ))}
 </select>
 <p className="text-[11px] text-[var(--text-muted)]">
 Only contracts, hotels and shops from this tenant can be linked together.
 </p>
 </div>

 {/* Select Quotation */}
 <div className="space-y-1.5">
 <label className="text-[12px] font-medium text-[var(--text-primary)]">
 Quotation Contract <span className="text-[var(--danger-text)]">*</span>
 </label>
 <select
 value={selectedQuotationId}
 onChange={(e) => {
 setSelectedQuotationId(e.target.value)
 const owner = linkQuotations.find((q) => String(q.id) === e.target.value)
 if (owner) setTargetLaundryId(owner.laundry_id)
 }}
 className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-hidden disabled:opacity-50"
 >
 <option value="">-- Choose Quotation Contract --</option>
 {linkQuotations.map((q) => (
 <option key={q.id} value={String(q.id)}>
 {q.client_name} — {q.quotation_title || 'Rate Agreement'} ({q.line_items?.length ?? 0} items){' '}
 {q.hotel_id ? '[Linked]' : '[Unlinked]'}
 </option>
 ))}
 </select>
 </div>

 {/* Connect target: hotel entity or the laundry itself */}
 <div className="space-y-1.5">
 <label className="text-[12px] font-medium text-[var(--text-primary)]">
 Connect quotation to
 </label>
 <div className="flex gap-2">
 {(['hotel', 'shop', 'laundry'] as const).map((kind) => (
 <button
 key={kind}
 type="button"
 onClick={() => {
 setLinkTargetKind(kind)
 setSelectedHotelId('')
 setSelectedShopId('')
 }}
 className={`flex-1 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors ${
 linkTargetKind === kind
 ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-[var(--brand-text)]'
 : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 {kind === 'hotel' ? 'A hotel' : kind === 'shop' ? 'A shop' : 'The laundry itself'}
 </button>
 ))}
 </div>
 <p className="text-[11px] text-[var(--text-muted)]">
 {linkTargetKind === 'hotel'
 ? 'Links the contract to a hotel entity under this tenant.'
 : linkTargetKind === 'shop'
 ? 'Links the contract to a shop entity under this tenant.'
 : 'Assigns this contract directly to the laundry tenant — no hotel or shop intermediary.'}
 </p>
 </div>

 {/* Select Target Hotel */}
 {linkTargetKind === 'hotel' && (
 <div className="space-y-1.5">
 <label className="text-[12px] font-medium text-[var(--text-primary)]">
 Destination Hotel <span className="text-[var(--danger-text)]">*</span>
 </label>
 <select
 value={selectedHotelId}
 onChange={(e) => {
 const hid = e.target.value
 setSelectedHotelId(hid)
 const owner = linkHotels.find((h) => h.hotel_id === hid)
 if (owner) setTargetLaundryId(owner.laundry_id)
 }}
 className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-hidden disabled:opacity-50"
 >
 <option value="">-- Choose Hotel Entity --</option>
 {linkHotels.map((h) => (
 <option key={h.id} value={h.hotel_id}>
 {h.name} ({h.hotel_code || h.hotel_id})
 </option>
 ))}
 </select>
 {!targetLaundryId && linkHotels.length > 0 && (
 <p className="text-[11px] text-[var(--text-muted)]">
 Choosing a hotel fills in its owning tenant.
 </p>
 )}
 {targetLaundryId && linkHotels.length === 0 && (
 <p className="text-[11px] text-[var(--warning-text)]">
 This tenant has no registered hotels yet. Register one from the Hotels page first.
 </p>
 )}
 </div>
 )}

 {/* Select Target Shop */}
 {linkTargetKind === 'shop' && (
 <div className="space-y-1.5">
 <label className="text-[12px] font-medium text-[var(--text-primary)]">
 Destination Shop <span className="text-[var(--danger-text)]">*</span>
 </label>
 <select
 value={selectedShopId}
 onChange={(e) => {
 const sid = e.target.value
 setSelectedShopId(sid)
 const owner = linkShops.find((s) => s.shop_id === sid)
 if (owner) setTargetLaundryId(owner.laundry_id)
 }}
 className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-hidden disabled:opacity-50"
 >
 <option value="">-- Choose Shop Entity --</option>
 {linkShops.map((s) => (
 <option key={s.id} value={s.shop_id}>
 {s.name} ({s.shop_code || s.shop_id})
 </option>
 ))}
 </select>
 {!targetLaundryId && linkShops.length > 0 && (
 <p className="text-[11px] text-[var(--text-muted)]">
 Choosing a shop fills in its owning tenant.
 </p>
 )}
 {targetLaundryId && linkShops.length === 0 && (
 <p className="text-[11px] text-[var(--warning-text)]">
 This tenant has no registered shops yet. Register one from the Shops page first.
 </p>
 )}
 </div>
 )}

 {linkTargetKind === 'laundry' && selectedLinkQuotation && (
 <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand)]/5 p-3 text-[12px] text-[var(--brand-text)]">
 <span className="font-semibold mb-1 block">Proposed connection</span>
 <div className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-[var(--text-primary)]">
 <FileText size={13} className="shrink-0" />
 <span className="min-w-0 truncate">{selectedLinkQuotation.client_name}</span>
 <Link2 size={13} className="shrink-0 text-[var(--brand)]" />
 <Buildings size={13} className="shrink-0" />
 <span className="min-w-0 truncate">
 {hierarchy?.laundries.find((l) => l.laundry_id === targetLaundryId)?.name || targetLaundryId}
 </span>
 </div>
 <p className="mt-1 text-[11px] text-[var(--text-muted)]">
 The contract will belong directly to this laundry tenant.
 </p>
 </div>
 )}

 {linkTargetKind === 'hotel' && selectedLinkQuotation && selectedLinkHotel && (
 <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand)]/5 p-3 text-[12px] text-[var(--brand-text)]">
 <span className="font-semibold mb-1 block">Proposed connection</span>
 <div className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-[var(--text-primary)]">
 <FileText size={13} className="shrink-0" />
 <span className="min-w-0 truncate">{selectedLinkQuotation.client_name}</span>
 <Link2 size={13} className="shrink-0 text-[var(--brand)]" />
 <Hotel size={13} className="shrink-0" />
 <span className="min-w-0 truncate">{selectedLinkHotel.name}</span>
 </div>
 <p className="mt-1 text-[11px] text-[var(--text-muted)]">
 Tenant: {selectedLinkHotel.laundry_name} · Rate cards, gatepasses and bills will follow this link.
 </p>
 </div>
 )}

 {linkTargetKind === 'shop' && selectedLinkQuotation && selectedLinkShop && (
 <div className="rounded-lg border border-[var(--brand)]/30 bg-[var(--brand)]/5 p-3 text-[12px] text-[var(--brand-text)]">
 <span className="font-semibold mb-1 block">Proposed connection</span>
 <div className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-[var(--text-primary)]">
 <FileText size={13} className="shrink-0" />
 <span className="min-w-0 truncate">{selectedLinkQuotation.client_name}</span>
 <Link2 size={13} className="shrink-0 text-[var(--brand)]" />
 <Store size={13} className="shrink-0" />
 <span className="min-w-0 truncate">{selectedLinkShop.name}</span>
 </div>
 <p className="mt-1 text-[11px] text-[var(--text-muted)]">
 Tenant: {selectedLinkShop.laundry_name} · The shop association will follow this link.
 </p>
 </div>
 )}
 </DialogBody>

 <DialogFooter className="gap-2">
 <Button variant="ghost" onClick={() => setLinkModalOpen(false)}>
 Cancel
 </Button>
 <Button
 variant="primary"
 disabled={
 !targetLaundryId ||
 !selectedQuotationId ||
 (linkTargetKind === 'hotel' && !selectedHotelId) ||
 (linkTargetKind === 'shop' && !selectedShopId) ||
 linkMutation.isPending
 }
 onClick={() => {
 linkMutation.mutate({
 quotationId: selectedQuotationId,
 hotelId: linkTargetKind === 'hotel' ? selectedHotelId : null,
 shopId: linkTargetKind === 'shop' ? selectedShopId : null,
 laundryId: targetLaundryId || undefined,
 kind: linkTargetKind,
 })
 }}
 className="gap-1.5"
 >
 <Link2 size={14} />
 {linkMutation.isPending ? 'Linking…' : 'Confirm Link'}
 </Button>
 </DialogFooter>
 </DialogContent>
 </Dialog>

 {/* ── Node Inspector Slide-over / Modal ─────────────────────────────────── */}
 {inspectedNode && (
 <Dialog open={!!inspectedNode} onOpenChange={() => setInspectedNode(null)}>
 <DialogContent className="max-w-lg">
 <DialogHeader>
 <DialogTitle className="flex items-center gap-2">
 {inspectedNode.type === 'hotel' && <Hotel size={18} className="text-[var(--success-text)]" />}
 {inspectedNode.type === 'shop' && <Store size={18} className="text-[var(--warning-text)]" />}
 {inspectedNode.type === 'laundry' && <Buildings size={18} className="text-[var(--brand)]" />}
 {inspectedNode.type === 'user' && <Users size={18} className="text-[var(--info-text)]" />}
 {inspectedNode.type === 'quotation' && <FileText size={18} className="text-[var(--brand)]" />}
 {inspectedNode.type.toUpperCase()}: {inspectedNode.data?.name || inspectedNode.data?.user_name || inspectedNode.data?.client_name || 'Node Details'}
 </DialogTitle>
 </DialogHeader>

 <DialogBody className="space-y-4">
 <div className="rounded-lg bg-[var(--surface-2)] p-3 space-y-2 text-[12.5px]">
 {Object.entries(inspectedNode.data || {}).map(([key, value]) => {
 if (typeof value === 'object' || key.startsWith('_')) return null
 return (
 <div key={key} className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-0.5 border-b border-[var(--border)]/50 pb-1 last:border-0">
 <span className="min-w-0 text-[var(--text-muted)] font-medium capitalize">{key.replace(/_/g, ' ')}:</span>
 <span className="min-w-0 font-semibold break-words text-[var(--text-primary)]">{String(value)}</span>
 </div>
 )
 })}
 </div>

 {/* Entity Shortcuts */}
 <div className="flex flex-wrap gap-2 pt-2">
 {inspectedNode.type === 'hotel' && (
 <>
 <Button
 variant="outline"
 size="sm"
 onClick={() => {
 navigate(`/gate-passes?search=${encodeURIComponent(inspectedNode.data.name)}`)
 setInspectedNode(null)
 }}
 >
 View Gate Passes
 </Button>
 <Button
 variant="outline"
 size="sm"
 onClick={() => {
 navigate(`/bills?search=${encodeURIComponent(inspectedNode.data.name)}`)
 setInspectedNode(null)
 }}
 >
 View Bills
 </Button>
 <Button
 variant="primary"
 size="sm"
 onClick={() => {
 openLinkDialog(undefined, inspectedNode.data.hotel_id, inspectedNode.laundryId)
 setInspectedNode(null)
 }}
 >
 Link Quotation
 </Button>
 </>
 )}

 {inspectedNode.type === 'quotation' && (
 <Button
 variant="primary"
 size="sm"
 onClick={() => {
 navigate(`/quotations/${inspectedNode.data.id}`)
 setInspectedNode(null)
 }}
 >
 Open Quotation Contract
 </Button>
 )}
 </div>
 </DialogBody>
 </DialogContent>
 </Dialog>
 )}
 </div>
 )
}
