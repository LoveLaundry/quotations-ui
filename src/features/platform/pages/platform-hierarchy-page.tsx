import { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ShieldCheck, Building2 as Buildings, Hotel, Store, Users, FileText,
  Search, X, ChevronRight, ChevronDown, Link2, Unlink,
  ArrowUpRight, CheckCircle2, AlertCircle, RefreshCw,
  Layers, Network, LayoutGrid, Plus, Eye,
} from 'lucide-react'
import { PageHeader } from '../../../components/ui/page-header'
import { StatCard } from '../../../components/ui/stat-card'
import { Badge } from '../../../components/ui/badge'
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

type ViewMode = 'tree' | 'cluster' | 'matrix'
type FilterType = 'all' | 'laundries' | 'hotels' | 'shops' | 'users' | 'quotations' | 'unlinked'

export default function PlatformHierarchyPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { enterSupport } = useAuth()

  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('tree')
  const [filterType, setFilterType] = useState<FilterType>('all')
  const [selectedLaundryFilter, setSelectedLaundryFilter] = useState<string>('all')
  
  // Expanded/collapsed branches tracking
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    root: true,
  })

  // Inspector slide-over state
  const [inspectedNode, setInspectedNode] = useState<{
    type: 'platform' | 'laundry' | 'hotel' | 'shop' | 'user' | 'quotation'
    data: any
    laundryId?: string
  } | null>(null)

  // Link Quotation Modal state
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const [selectedQuotationId, setSelectedQuotationId] = useState<string>('')
  const [selectedHotelId, setSelectedHotelId] = useState<string>('')
  const [targetLaundryId, setTargetLaundryId] = useState<string>('')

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
      const initial: Record<string, boolean> = { root: true }
      hierarchy.laundries.forEach((l) => {
        initial[`laundry_${l.laundry_id}`] = true
        initial[`hotels_${l.laundry_id}`] = true
        initial[`shops_${l.laundry_id}`] = true
        initial[`users_${l.laundry_id}`] = false
        initial[`quotes_${l.laundry_id}`] = true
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
    const all: Record<string, boolean> = { root: true }
    hierarchy.laundries.forEach((l) => {
      all[`laundry_${l.laundry_id}`] = true
      all[`hotels_${l.laundry_id}`] = true
      all[`shops_${l.laundry_id}`] = true
      all[`users_${l.laundry_id}`] = true
      all[`quotes_${l.laundry_id}`] = true
    })
    setExpandedNodes(all)
  }

  const collapseAll = () => {
    setExpandedNodes({ root: true })
  }

  // Mutation to link / unlink a quotation
  const linkMutation = useMutation({
    mutationFn: async ({
      quotationId,
      hotelId,
      laundryId,
    }: {
      quotationId: string | number
      hotelId: string | null
      laundryId?: string
    }) => {
      return quotationService.linkHotel(quotationId, hotelId, laundryId)
    },
    onSuccess: (updated) => {
      toast.success(
        updated.hotel_id
          ? `Quotation linked to hotel: ${updated.client_name}`
          : 'Quotation unlinked from hotel',
      )
      void qc.invalidateQueries({ queryKey: ['platform-hierarchy'] })
      void qc.invalidateQueries({ queryKey: ['quotations'] })
      void qc.invalidateQueries({ queryKey: ['registry', 'hotels'] })
      setLinkModalOpen(false)
      setSelectedQuotationId('')
      setSelectedHotelId('')
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to update quotation link')
    },
  })

  const openLinkDialog = (quoteId?: string | number, hotelId?: string, laundryId?: string) => {
    if (quoteId) setSelectedQuotationId(String(quoteId))
    if (hotelId) setSelectedHotelId(hotelId)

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
        : undefined
    if (owner) setTargetLaundryId(owner.laundry_id)
  }, [hierarchy, linkModalOpen, selectedHotelId, selectedQuotationId, targetLaundryId])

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
        quotations = quotations.filter((qt) => !qt.hotel_id)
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
  const selectedLinkQuotation = linkQuotations.find((q) => String(q.id) === selectedQuotationId)
  const selectedLinkHotel = linkHotels.find((h) => h.hotel_id === selectedHotelId)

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
          </div>
        </div>
      </div>

      {/* ── Main Tree / Cluster Canvas ────────────────────────────────────────── */}
      {isLoading ? (
        <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-12 text-center">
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
      ) : !filteredData?.laundries.length ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-1)] p-12 text-center">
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
            }}
            className="mt-4"
          >
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className="relative space-y-6">
          {/* ── Level 0: Platform Root Node ──────────────────────────────────── */}
          <div className="flex flex-col items-center">
            <div
              onClick={() =>
                setInspectedNode({
                  type: 'platform',
                  data: filteredData.platform_admin,
                })
              }
              className="group relative flex min-w-0 max-w-full cursor-pointer flex-wrap items-center gap-3.5 rounded-2xl border-2 border-[var(--brand)] bg-[var(--surface-1)] px-5 py-3.5 shadow-md transition-all hover:shadow-lg"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand)] text-white shadow-xs">
                <ShieldCheck size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="text-[14px] font-bold text-[var(--text-primary)]">
                    LoveLaundry Platform SuperAdmin
                  </span>
                  <Badge tone="brand" size="xs">Root Authority</Badge>
                </div>
                <p className="text-[12px] text-[var(--text-muted)]">
                  {filteredData.laundries.length} Tenants · {filteredData.stats.total_hotels} Connected Hotels · {filteredData.stats.total_quotations} Contracts
                </p>
              </div>
              <ChevronRight
                size={16}
                className="text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100"
              />
            </div>

            {/* Vertical connector down from Root */}
            <div className="h-8 w-0.5 bg-[var(--brand)] opacity-60" />
          </div>

          {/* ── Level 1: Laundries List ──────────────────────────────────────── */}
          <div className="space-y-6">
            {filteredData.laundries.map((laundry) => {
              const laundryKey = `laundry_${laundry.laundry_id}`
              const isLaundryExpanded = !!expandedNodes[laundryKey]
              const hotelsKey = `hotels_${laundry.laundry_id}`
              const areHotelsExpanded = !!expandedNodes[hotelsKey]
              const shopsKey = `shops_${laundry.laundry_id}`
              const areShopsExpanded = !!expandedNodes[shopsKey]
              const usersKey = `users_${laundry.laundry_id}`
              const areUsersExpanded = !!expandedNodes[usersKey]
              const quotesKey = `quotes_${laundry.laundry_id}`
              const areQuotesExpanded = !!expandedNodes[quotesKey]

              return (
                <div key={laundry.id} className="relative min-w-0 max-w-full pl-5 md:pl-7">
                  {/* Tree rail: root → tenant */}
                  <span
                    aria-hidden
                    className="absolute left-2 top-0 h-full w-px bg-[var(--border)]"
                  />
                  <span
                    aria-hidden
                    className="absolute left-2 top-8 h-px w-5 bg-[var(--border)]"
                  />
                  <span
                    aria-hidden
                    className="absolute left-1 top-7 h-2.5 w-2.5 rounded-full border-2 border-[var(--brand)] bg-[var(--surface-1)]"
                  />

                  <div className="min-w-0 max-w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-4.5 shadow-sm transition-all hover:border-[var(--brand-muted,var(--border))]">
                  {/* Laundry Header Row */}
                  <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleNode(laundryKey)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--text-primary)] hover:bg-[var(--surface-3)]"
                      >
                        {isLaundryExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                      </button>

                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xl shadow-2xs">
                        {laundry.icon || '🏭'}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <h3
                            onClick={() =>
                              setInspectedNode({
                                type: 'laundry',
                                data: laundry,
                                laundryId: laundry.laundry_id,
                              })
                            }
                            className="cursor-pointer text-[14.5px] font-bold text-[var(--text-primary)] hover:text-[var(--brand)] hover:underline"
                          >
                            {laundry.name}
                          </h3>
                          <Badge
                            tone={
                              laundry.status === 'ACTIVE'
                                ? 'success'
                                : laundry.status === 'SUSPENDED'
                                ? 'warning'
                                : 'neutral'
                            }
                            dot
                            size="xs"
                          >
                            {laundry.status}
                          </Badge>
                          <span className="text-[11.5px] text-[var(--text-muted)]">
                            ID: <code className="font-mono text-[11px]">{laundry.laundry_id}</code>
                          </span>
                        </div>

                        <p className="text-[12px] text-[var(--text-muted)]">
                          {laundry.location || 'Central Facility'} · {laundry.br_number ? `BR: ${laundry.br_number}` : ''} · Plan: {laundry.subscription_plan || 'Standard'}
                        </p>
                      </div>
                    </div>

                    {/* Stats & Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)]">
                        <Hotel size={13} className="text-[var(--success-text)]" />
                        <span>{laundry.stats.hotels_count} Hotels</span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)]">
                        <FileText size={13} className="text-[var(--brand)]" />
                        <span>{laundry.stats.quotations_count} Quotes</span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)]">
                        <Store size={13} className="text-[var(--warning-text)]" />
                        <span>{laundry.stats.shops_count} Shops</span>
                      </div>
                      <div className="flex items-center gap-1.5 rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-primary)]">
                        <Users size={13} className="text-[var(--info-text)]" />
                        <span>{laundry.stats.users_count} Staff</span>
                      </div>

                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          enterSupport({
                            token: '',
                            laundry_id: laundry.laundry_id,
                            role: 'ADMIN',
                          } as any)
                        }
                        title="Optional support session — linking does not require this"
                        className="gap-1 text-[11.5px]"
                      >
                        <ArrowUpRight size={12} /> Support Entry
                      </Button>
                    </div>
                  </div>

                  {/* Laundry Expanded Branches */}
                  {isLaundryExpanded && (
                    <div className="relative mt-4 space-y-4 border-t border-[var(--border)] pl-4 pt-4">
                      <span
                        aria-hidden
                        className="absolute left-0 top-0 h-full w-px bg-[var(--border)]"
                      />
                      {/* ── Sub-Branch 1: Connected Hotels ────────────────── */}
                      <div className="relative min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
                        <span
                          aria-hidden
                          className="absolute -left-4 top-7 h-px w-4 bg-[var(--border)]"
                        />
                        <span
                          aria-hidden
                          className="absolute -left-[18px] top-6 h-2 w-2 rounded-full bg-[var(--brand)]"
                        />
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pb-2">
                          <button
                            type="button"
                            onClick={() => toggleNode(hotelsKey)}
                            className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--brand)]"
                          >
                            {areHotelsExpanded ? (
                              <ChevronDown size={14} />
                            ) : (
                              <ChevronRight size={14} />
                            )}
                            <Hotel size={15} className="text-[var(--success-text)]" />
                            <span>Connected Hotels</span>
                            <Badge tone="success" size="xs">
                              {laundry.hotels.length}
                            </Badge>
                          </button>

                          <Link
                            to="/hotels"
                            className="text-[11.5px] font-medium text-[var(--brand)] hover:underline"
                          >
                            Manage Hotels →
                          </Link>
                        </div>

                        {areHotelsExpanded && (
                          <div className="mt-2 grid min-w-0 max-w-full grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                            {laundry.hotels.length === 0 ? (
                              <p className="col-span-full py-2 text-[12px] text-[var(--text-muted)] italic">
                                No hotels connected to this laundry tenant yet.
                              </p>
                            ) : (
                              laundry.hotels.map((hotel) => (
                                <div
                                  key={hotel.id}
                                  className="group relative flex min-w-0 max-w-full flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-3 shadow-2xs transition-all hover:border-[var(--brand)] hover:shadow-xs"
                                >
                                  <div className="w-full min-w-0 max-w-full">
                                    <div className="flex w-full min-w-0 flex-wrap items-start justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="shrink-0 text-base">{hotel.icon || '🏨'}</span>
                                        <div className="min-w-0">
                                          <h4
                                            onClick={() =>
                                              setInspectedNode({
                                                type: 'hotel',
                                                data: hotel,
                                                laundryId: laundry.laundry_id,
                                              })
                                            }
                                            className="truncate text-[13px] font-bold text-[var(--text-primary)] cursor-pointer hover:text-[var(--brand)] hover:underline"
                                          >
                                            {hotel.name}
                                          </h4>
                                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                                            Code: {hotel.hotel_code || hotel.hotel_id} · {hotel.location || 'Colombo'}
                                          </p>
                                        </div>
                                      </div>
                                      <Badge
                                        tone={hotel.status === 'ACTIVE' ? 'success' : 'neutral'}
                                        size="xs"
                                        className="shrink-0"
                                      >
                                        {hotel.status}
                                      </Badge>
                                    </div>

                                    {/* Linked Quotations Section */}
                                    <div className="mt-2.5 min-w-0 max-w-full space-y-1.5 border-l border-[var(--border)] pl-2.5">
                                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--text-muted)]">
                                        <span className="font-semibold text-[var(--text-primary)]">
                                          Contract Price List:
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openLinkDialog(undefined, hotel.hotel_id, laundry.laundry_id)
                                          }
                                          className="text-[11px] font-medium text-[var(--brand)] hover:underline flex items-center gap-0.5"
                                        >
                                          <Plus size={11} /> Link Quote
                                        </button>
                                      </div>

                                      {hotel.linked_quotations.length === 0 ? (
                                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 rounded-md bg-[var(--warning-soft)]/50 px-2 py-1 text-[11px] text-[var(--warning-text)]">
                                          <span className="flex items-center gap-1">
                                            <AlertCircle size={11} /> No quotation linked
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openLinkDialog(undefined, hotel.hotel_id, laundry.laundry_id)
                                            }
                                            className="font-semibold underline hover:text-[var(--brand)]"
                                          >
                                            Link Now
                                          </button>
                                        </div>
                                      ) : (
                                        hotel.linked_quotations.map((lq) => (
                                          <div
                                            key={lq.id}
                                            className="flex min-w-0 flex-wrap items-center justify-between gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11.5px]"
                                          >
                                            <div className="min-w-0 flex-1 truncate pr-2">
                                              <span className="font-medium text-[var(--text-primary)] truncate block">
                                                {lq.quotation_title || lq.client_name}
                                              </span>
                                              <span className="text-[10px] text-[var(--text-muted)]">
                                                {lq.line_items?.length ?? 0} items · {lq.status}
                                              </span>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                              <Link
                                                to={`/quotations/${lq.id}`}
                                                className="text-[var(--text-muted)] hover:text-[var(--brand)] p-0.5"
                                                title="View Quotation"
                                              >
                                                <Eye size={12} />
                                              </Link>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  linkMutation.mutate({
                                                    quotationId: lq.id,
                                                    hotelId: null,
                                                    laundryId: laundry.laundry_id,
                                                  })
                                                }
                                                className="text-[var(--text-muted)] hover:text-[var(--danger-text)] p-0.5"
                                                title="Unlink from this hotel"
                                              >
                                                <Unlink size={12} />
                                              </button>
                                            </div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>

                                  {/* Hotel Quick Links Footer */}
                                  <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-[11px]">
                                    <Link
                                      to={`/gate-passes?search=${encodeURIComponent(hotel.name)}`}
                                      className="text-[var(--text-muted)] hover:text-[var(--brand)]"
                                    >
                                      Gate Passes →
                                    </Link>
                                    <Link
                                      to={`/bills?search=${encodeURIComponent(hotel.name)}`}
                                      className="text-[var(--text-muted)] hover:text-[var(--brand)]"
                                    >
                                      Bills →
                                    </Link>
                                    <Link
                                      to={`/support/hotels/${hotel.hotel_id}`}
                                      className="font-medium text-[var(--brand)] hover:underline"
                                    >
                                      Support Entry
                                    </Link>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      {/* ── Sub-Branch 2: Quotations & Contracts ──────────── */}
                      <div className="relative min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
                        <span
                          aria-hidden
                          className="absolute -left-4 top-7 h-px w-4 bg-[var(--border)]"
                        />
                        <span
                          aria-hidden
                          className="absolute -left-[18px] top-6 h-2 w-2 rounded-full bg-[var(--brand)]"
                        />
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pb-2">
                          <button
                            type="button"
                            onClick={() => toggleNode(quotesKey)}
                            className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--brand)]"
                          >
                            {areQuotesExpanded ? (
                              <ChevronDown size={14} />
                            ) : (
                              <ChevronRight size={14} />
                            )}
                            <FileText size={15} className="text-[var(--brand)]" />
                            <span>Quotation Contracts & Price Lists</span>
                            <Badge tone="brand" size="xs">
                              {laundry.quotations.length}
                            </Badge>
                          </button>

                          <Link
                            to="/quotations"
                            className="text-[11.5px] font-medium text-[var(--brand)] hover:underline"
                          >
                            All Quotations →
                          </Link>
                        </div>

                        {areQuotesExpanded && (
                          <div className="mt-2 grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {laundry.quotations.length === 0 ? (
                              <p className="col-span-full py-2 text-[12px] text-[var(--text-muted)] italic">
                                No quotations created under this laundry yet.
                              </p>
                            ) : (
                              laundry.quotations.map((q) => {
                                const isLinked = Boolean(q.hotel_id)
                                return (
                                  <div
                                    key={q.id}
                                    className={`flex min-w-0 max-w-full flex-col justify-between rounded-lg border p-2.5 transition-all ${
                                      isLinked
                                        ? 'border-[var(--border)] bg-[var(--surface-1)]'
                                        : 'border-[var(--warning-border)] bg-[var(--warning-soft)]/20'
                                    }`}
                                  >
                                    <div>
                                      <div className="flex min-w-0 flex-wrap items-start justify-between gap-1">
                                        <h5
                                          onClick={() =>
                                            setInspectedNode({
                                              type: 'quotation',
                                              data: q,
                                              laundryId: laundry.laundry_id,
                                            })
                                          }
                                          className="cursor-pointer truncate text-[12px] font-bold text-[var(--text-primary)] hover:text-[var(--brand)] hover:underline"
                                        >
                                          {q.client_name}
                                        </h5>
                                        <Badge
                                          tone={isLinked ? 'success' : 'warning'}
                                          size="xs"
                                          className="shrink-0"
                                        >
                                          {isLinked ? 'Linked' : 'Unlinked'}
                                        </Badge>
                                      </div>

                                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                                        {q.quotation_title || 'General Rate Agreement'}
                                      </p>

                                      <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                                        {q.line_items?.length ?? 0} item rates · Tag: {q.tag || 'shop'}
                                      </p>
                                    </div>

                                    <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-1.5 text-[11px]">
                                      <Link
                                        to={`/quotations/${q.id}`}
                                        className="text-[var(--brand)] hover:underline"
                                      >
                                        View
                                      </Link>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          openLinkDialog(q.id, q.hotel_id || undefined, laundry.laundry_id)
                                        }
                                        className="font-medium text-[var(--brand)] hover:underline"
                                      >
                                        {isLinked ? 'Change Link' : '⚡ Link to Hotel'}
                                      </button>
                                    </div>
                                  </div>
                                )
                              })
                            )}
                          </div>
                        )}
                      </div>

                      {/* ── Sub-Branch 3: Connected Shops ─────────────────── */}
                      <div className="relative min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
                        <span
                          aria-hidden
                          className="absolute -left-4 top-7 h-px w-4 bg-[var(--border)]"
                        />
                        <span
                          aria-hidden
                          className="absolute -left-[18px] top-6 h-2 w-2 rounded-full bg-[var(--brand)]"
                        />
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pb-1">
                          <button
                            type="button"
                            onClick={() => toggleNode(shopsKey)}
                            className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--brand)]"
                          >
                            {areShopsExpanded ? (
                              <ChevronDown size={14} />
                            ) : (
                              <ChevronRight size={14} />
                            )}
                            <Store size={15} className="text-[var(--warning-text)]" />
                            <span>Connected Shops & Outlets</span>
                            <Badge tone="warning" size="xs">
                              {laundry.shops.length}
                            </Badge>
                          </button>

                          <Link
                            to="/shops"
                            className="text-[11.5px] font-medium text-[var(--brand)] hover:underline"
                          >
                            Manage Shops →
                          </Link>
                        </div>

                        {areShopsExpanded && (
                          <div className="mt-2 grid min-w-0 max-w-full grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                            {laundry.shops.length === 0 ? (
                              <p className="col-span-full py-2 text-[12px] text-[var(--text-muted)] italic">
                                No retail shops configured for this tenant.
                              </p>
                            ) : (
                              laundry.shops.map((shop) => (
                                <div
                                  key={shop.id}
                                  className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="shrink-0 text-base">{shop.icon || '🏪'}</span>
                                    <div className="min-w-0">
                                      <h5
                                        onClick={() =>
                                          setInspectedNode({
                                            type: 'shop',
                                            data: shop,
                                            laundryId: laundry.laundry_id,
                                          })
                                        }
                                        className="cursor-pointer truncate text-[12.5px] font-bold text-[var(--text-primary)] hover:text-[var(--brand)] hover:underline"
                                      >
                                        {shop.name}
                                      </h5>
                                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                                        Code: {shop.shop_code || shop.shop_id} · {shop.location || 'Retail'}
                                      </p>
                                    </div>
                                  </div>
                                  <Link
                                    to={`/support/shops/${shop.shop_id}`}
                                    className="shrink-0 whitespace-nowrap text-[11px] font-medium text-[var(--brand)] hover:underline"
                                  >
                                    Support Entry
                                  </Link>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>

                      {/* ── Sub-Branch 4: Assigned Users ──────────────────── */}
                      <div className="relative min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
                        <span
                          aria-hidden
                          className="absolute -left-4 top-7 h-px w-4 bg-[var(--border)]"
                        />
                        <span
                          aria-hidden
                          className="absolute -left-[18px] top-6 h-2 w-2 rounded-full bg-[var(--brand)]"
                        />
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pb-1">
                          <button
                            type="button"
                            onClick={() => toggleNode(usersKey)}
                            className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--brand)]"
                          >
                            {areUsersExpanded ? (
                              <ChevronDown size={14} />
                            ) : (
                              <ChevronRight size={14} />
                            )}
                            <Users size={15} className="text-[var(--info-text)]" />
                            <span>Assigned Laundry Personnel</span>
                            <Badge tone="info" size="xs">
                              {laundry.assigned_users.length}
                            </Badge>
                          </button>

                          <Link
                            to="/users"
                            className="text-[11.5px] font-medium text-[var(--brand)] hover:underline"
                          >
                            Manage Users →
                          </Link>
                        </div>

                        {areUsersExpanded && (
                          <div className="mt-2 grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {laundry.assigned_users.length === 0 ? (
                              <p className="col-span-full py-2 text-[12px] text-[var(--text-muted)] italic">
                                No staff accounts assigned to this laundry yet.
                              </p>
                            ) : (
                              laundry.assigned_users.map((u) => (
                                <div
                                  key={u.id}
                                  onClick={() =>
                                    setInspectedNode({
                                      type: 'user',
                                      data: u,
                                      laundryId: laundry.laundry_id,
                                    })
                                  }
                                  className="flex min-w-0 max-w-full cursor-pointer flex-wrap items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] p-2 hover:border-[var(--brand)]"
                                >
                                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand)]/10 text-[11px] font-bold text-[var(--brand)]">
                                    {u.user_name.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                                      {u.user_name}
                                    </p>
                                    <p className="truncate text-[10.5px] text-[var(--text-muted)]">
                                      {u.role_id} · {u.auth_id}
                                    </p>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Link Quotation Modal ──────────────────────────────────────────────── */}
      <Dialog open={linkModalOpen} onOpenChange={setLinkModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 size={18} className="text-[var(--brand)]" />
              Link Quotation Contract to Hotel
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
                Only contracts and hotels from this tenant can be linked together.
              </p>
            </div>

            {/* Select Quotation */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--text-primary)]">
                Quotation Contract <span className="text-[var(--danger-text)]">*</span>
              </label>
              <select
                value={selectedQuotationId}
                disabled={!targetLaundryId}
                onChange={(e) => setSelectedQuotationId(e.target.value)}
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

            {/* Select Target Hotel */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--text-primary)]">
                Destination Hotel <span className="text-[var(--danger-text)]">*</span>
              </label>
              <select
                value={selectedHotelId}
                disabled={!targetLaundryId}
                onChange={(e) => setSelectedHotelId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-hidden disabled:opacity-50"
              >
                <option value="">-- Choose Hotel Entity --</option>
                {linkHotels.map((h) => (
                  <option key={h.id} value={h.hotel_id}>
                    {h.name} ({h.hotel_code || h.hotel_id})
                  </option>
                ))}
              </select>
              {targetLaundryId && linkHotels.length === 0 && (
                <p className="text-[11px] text-[var(--warning-text)]">
                  This tenant has no registered hotels yet. Register one from the Hotels page first.
                </p>
              )}
            </div>

            {selectedLinkQuotation && selectedLinkHotel && (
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
                !selectedHotelId ||
                linkMutation.isPending
              }
              onClick={() => {
                linkMutation.mutate({
                  quotationId: selectedQuotationId,
                  hotelId: selectedHotelId,
                  laundryId: targetLaundryId || undefined,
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
