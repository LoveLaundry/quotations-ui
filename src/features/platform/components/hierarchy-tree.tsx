import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Eye,
  FileText,
  Hotel,
  Link2,
  Maximize2,
  Move,
  RotateCcw,
  ShieldCheck,
  Store,
  Unlink,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { cn } from '../../../lib/utils'
import type { Quotation } from '../../../types/quotation'
import type {
  HierarchyHotel,
  HierarchyLaundry,
  HierarchyShop,
  HierarchyUser,
  PlatformHierarchyData,
} from '../services/hierarchy.service'
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  ROOT_NODE_KEY,
  categoryNodeKey,
  entityNodeKey,
  laundryNodeKey,
  nodeRelation,
  type NodeRelation,
  type TreeCategory,
} from '../lib/platform-tree'
import './hierarchy-tree.css'

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export type HierarchyInspectPayload = {
  type: 'platform' | 'laundry' | 'hotel' | 'shop' | 'user' | 'quotation'
  data: any
  laundryId?: string
}

export interface HierarchyTreeProps {
  data: PlatformHierarchyData
  expandedNodes: Record<string, boolean>
  selectedKey: string | null
  searchQuery: string
  compact?: boolean
  onToggle: (key: string) => void
  onSelect: (key: string) => void
  onInspect: (payload: HierarchyInspectPayload) => void
  onLink: (quotationId?: string | number, hotelId?: string, laundryId?: string) => void
  onUnlink: (quotationId: string | number, laundryId: string) => void
  onSupportEntry: (laundryId: string) => void
}

type NodeTone =
  | 'root'
  | 'laundry'
  | 'hotels'
  | 'quotations'
  | 'shops'
  | 'users'
  | 'hotel'
  | 'quotation'
  | 'shop'
  | 'user'

const CATEGORY_META: Record<
  TreeCategory,
  { tone: NodeTone; icon: ReactNode; route: string; manage: string }
> = {
  hotels: { tone: 'hotels', icon: <Hotel size={15} />, route: '/hotels', manage: 'Manage' },
  quotations: {
    tone: 'quotations',
    icon: <FileText size={15} />,
    route: '/quotations',
    manage: 'All quotes',
  },
  shops: { tone: 'shops', icon: <Store size={15} />, route: '/shops', manage: 'Manage' },
  users: { tone: 'users', icon: <Users size={15} />, route: '/users', manage: 'Manage' },
}

const STATUS_TONE = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  INACTIVE: 'neutral',
} as const

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function relationClass(key: string, selectedKey: string | null): string {
  const relation = nodeRelation(key, selectedKey)
  return relation === 'none' ? '' : `is-${relation}`
}

function StatusBadge({ status }: { status?: string | null }) {
  const value = status || 'ACTIVE'
  const tone = value.toUpperCase() in STATUS_TONE
    ? STATUS_TONE[value.toUpperCase() as keyof typeof STATUS_TONE]
    : 'neutral'
  return (
    <Badge tone={tone} dot size="xs">
      {value}
    </Badge>
  )
}

function TreeNodeFrame({
  nodeKey,
  selectedKey,
  tone,
  icon,
  eyebrow,
  title,
  subtitle,
  meta,
  actions,
  detail,
  className,
  onSelect,
}: {
  nodeKey: string
  selectedKey: string | null
  tone: NodeTone
  icon: ReactNode
  eyebrow?: string
  title: ReactNode
  subtitle?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  detail?: ReactNode
  className?: string
  onSelect: (key: string) => void
}) {
  return (
    <div
      className={cn(
        'tree-node',
        `tree-node--${tone}`,
        relationClass(nodeKey, selectedKey),
        className,
      )}
      data-node-key={nodeKey}
    >
      <div className="tree-node-head">
        <button
          type="button"
          className="tree-node-select"
          onClick={() => onSelect(nodeKey)}
          title="Select node and highlight its connections"
        >
          <span className="tree-node-icon" aria-hidden>
            {icon}
          </span>
          <span className="tree-node-copy">
            {eyebrow && <span className="tree-node-eyebrow">{eyebrow}</span>}
            <span className="tree-node-title">{title}</span>
            {subtitle && <span className="tree-node-subtitle">{subtitle}</span>}
          </span>
        </button>
        {actions && <div className="tree-node-actions">{actions}</div>}
      </div>
      {meta && <div className="tree-node-meta">{meta}</div>}
      {detail && <div className="tree-node-detail">{detail}</div>}
    </div>
  )
}

function TreeLeaf({ children }: { children: ReactNode }) {
  return (
    <div data-tree-branch="true" className="tree-leaf-branch">
      <div data-tree-anchor className="tree-empty-leaf">
        {children}
      </div>
    </div>
  )
}

function TreeChildren({
  children,
  active,
}: {
  children: ReactNode
  active: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)

  useIsomorphicLayoutEffect(() => {
    const container = ref.current
    if (!container) return

    const branches = Array.from(container.children).filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement && child.dataset.treeBranch === 'true',
    )
    const centers: number[] = []

    branches.forEach((branch) => {
      const anchor = branch.querySelector<HTMLElement>('[data-tree-anchor]')
      if (!anchor) return
      const anchorCenter = anchor.offsetTop + anchor.offsetHeight / 2
      branch.style.setProperty('--branch-anchor', `${Math.round(anchorCenter)}px`)
      centers.push(branch.offsetTop + anchorCenter)
    })

    if (centers.length > 0) {
      container.style.setProperty('--tree-rail-start', `${Math.round(centers[0])}px`)
      container.style.setProperty(
        '--tree-rail-end',
        `${Math.round(centers[centers.length - 1])}px`,
      )
    }
  })

  useEffect(() => {
    const container = ref.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const container2 = ref.current
      if (!container2) return
      container2.dispatchEvent(new Event('tree:remeasure'))
    })
    const recalculate = () => {
      const branches = Array.from(container.children).filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && child.dataset.treeBranch === 'true',
      )
      const centers: number[] = []
      branches.forEach((branch) => {
        const anchor = branch.querySelector<HTMLElement>('[data-tree-anchor]')
        if (!anchor) return
        const anchorCenter = anchor.offsetTop + anchor.offsetHeight / 2
        branch.style.setProperty('--branch-anchor', `${Math.round(anchorCenter)}px`)
        centers.push(branch.offsetTop + anchorCenter)
      })
      if (centers.length > 0) {
        container.style.setProperty('--tree-rail-start', `${Math.round(centers[0])}px`)
        container.style.setProperty(
          '--tree-rail-end',
          `${Math.round(centers[centers.length - 1])}px`,
        )
      }
    }
    observer.observe(container)
    Array.from(container.children).forEach((child) => observer.observe(child))
    container.addEventListener('tree:remeasure', recalculate)
    return () => {
      container.removeEventListener('tree:remeasure', recalculate)
      observer.disconnect()
    }
  }, [children])

  return (
    <div ref={ref} className={cn('tree-children', active && 'is-active')}>
      {children}
    </div>
  )
}

function TreeBranch({
  nodeKey,
  selectedKey,
  node,
  children,
}: {
  nodeKey: string
  selectedKey: string | null
  node: ReactNode
  children?: ReactNode
}) {
  const hasChildren = children !== undefined && children !== null && children !== false
  const relation: NodeRelation = nodeRelation(nodeKey, selectedKey)
  const highlightChildren = relation === 'selected' || relation === 'ancestor'

  return (
    <div
      className={cn('tree-branch', relationClass(nodeKey, selectedKey))}
      data-tree-branch="true"
      data-node-key={nodeKey}
    >
      <div className="tree-branch-row">
        <div data-tree-anchor className="tree-branch-node">
          {node}
        </div>
        {hasChildren && (
          <>
            <div
              aria-hidden
              className={cn('tree-connector', highlightChildren && 'is-active')}
            />
            <TreeChildren active={highlightChildren}>{children}</TreeChildren>
          </>
        )}
      </div>
    </div>
  )
}

function AdminLine({ users, label }: { users?: Array<{ user_name?: string }>; label: string }) {
  if (!users?.length) return null
  const names = users.slice(0, 2).map((user) => user.user_name || 'Unnamed admin')
  const extra = users.length - names.length
  return (
    <div className="tree-admin-line">
      <Users size={11} aria-hidden />
      <span>
        {label}: {names.join(', ')}
        {extra > 0 ? ` +${extra}` : ''}
      </span>
    </div>
  )
}

function matchesQuery(value: string | null | undefined, query: string): boolean {
  return Boolean(value && query && value.toLowerCase().includes(query))
}

/**
 * The canvas deliberately uses a transform instead of native scroll so parent
 * and child connectors stay in one coordinate space while panning and zooming.
 */
function HierarchyTreeCanvas({
  data,
  expandedNodes,
  selectedKey,
  searchQuery,
  compact,
  onToggle,
  onSelect,
  onInspect,
  onLink,
  onUnlink,
  onSupportEntry,
}: HierarchyTreeProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 28, y: 28 })
  const [isPanning, setIsPanning] = useState(false)

  const fitToScreen = useCallback(() => {
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content) return
    const availableWidth = Math.max(viewport.clientWidth - 64, 240)
    const availableHeight = Math.max(viewport.clientHeight - 64, 240)
    const scale = clamp(
      Math.min(availableWidth / Math.max(content.offsetWidth, 1), availableHeight / Math.max(content.offsetHeight, 1)),
      0.15,
      2.5,
    )
    setZoom(scale)
    setPan({
      x: (viewport.clientWidth - content.offsetWidth * scale) / 2,
      y: (viewport.clientHeight - content.offsetHeight * scale) / 2,
    })
  }, [])

  const resetView = () => {
    setZoom(1)
    setPan({ x: 28, y: 28 })
  }

  const zoomAt = useCallback(
    (nextZoom: number, clientX: number, clientY: number) => {
      const viewport = viewportRef.current
      if (!viewport) return
      const bounded = clamp(nextZoom, 0.15, 2.5)
      const rect = viewport.getBoundingClientRect()
      const pointX = clientX - rect.left
      const pointY = clientY - rect.top
      const worldX = (pointX - pan.x) / zoom
      const worldY = (pointY - pan.y) / zoom
      setPan({ x: pointX - worldX * bounded, y: pointY - worldY * bounded })
      setZoom(bounded)
    },
    [zoom, pan],
  )

  const zoomFromCenter = (factor: number) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    zoomAt(zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2)
  }

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        zoomAt(zoom * Math.exp(-event.deltaY * 0.002), event.clientX, event.clientY)
      } else {
        setPan((current) => ({ x: current.x - event.deltaX, y: current.y - event.deltaY }))
      }
    }
    viewport.addEventListener('wheel', handleWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', handleWheel)
  }, [zoomAt, zoom])

  useEffect(() => {
    const frame = requestAnimationFrame(() => fitToScreen())
    return () => cancelAnimationFrame(frame)
  }, [data, fitToScreen])

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target
    if (
      target instanceof Element &&
      target.closest('button, a, input, select, textarea, [data-tree-no-pan]')
    ) {
      return
    }
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
    setIsPanning(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    setPan({
      x: drag.panX + event.clientX - drag.x,
      y: drag.panY + event.clientY - drag.y,
    })
  }

  const endPan = () => {
    dragRef.current = null
    setIsPanning(false)
  }

  const query = searchQuery.trim().toLowerCase()

  const renderHotel = (hotel: HierarchyHotel, laundry: HierarchyLaundry) => {
    const key = entityNodeKey('hotels', laundry.laundry_id, hotel.hotel_id || hotel.id)
    const contractCount = hotel.linked_quotations?.length ?? hotel.stats?.quotations_count ?? 0
    return (
      <TreeBranch key={key} nodeKey={key} selectedKey={selectedKey}
        node={
          <TreeNodeFrame
            nodeKey={key}
            selectedKey={selectedKey}
            tone="hotel"
            icon={<span className="tree-emoji">{hotel.icon || '🏨'}</span>}
            eyebrow="Connected hotel"
            title={hotel.name}
            subtitle={`${hotel.hotel_code || hotel.hotel_id} · ${hotel.location || 'Location not set'}`}
            meta={
              <>
                <StatusBadge status={hotel.status} />
                <Badge tone="brand" size="xs">
                  {contractCount} {contractCount === 1 ? 'contract' : 'contracts'}
                </Badge>
                {matchesQuery(hotel.name, query) && <Badge tone="info" size="xs">Match</Badge>}
              </>
            }
            actions={
              <>
                <Button variant="ghost" size="icon-sm" title="Inspect hotel"
                  onClick={() => onInspect({ type: 'hotel', data: hotel, laundryId: laundry.laundry_id })}>
                  <Eye size={13} />
                </Button>
                <Button variant="ghost" size="xs" title="Link a quotation to this hotel"
                  onClick={() => onLink(undefined, hotel.hotel_id, laundry.laundry_id)}>
                  <Link2 size={12} /> Link
                </Button>
              </>
            }
            detail={
              <>
                <AdminLine users={hotel.assigned_users} label="Hotel administrators" />
                <div className="tree-linked-panel">
                  <div className="tree-linked-head">
                    <span>Contract price lists</span>
                    <button type="button"
                      onClick={() => onLink(undefined, hotel.hotel_id, laundry.laundry_id)}>
                      <Link2 size={10} /> Link quote
                    </button>
                  </div>
                  {hotel.linked_quotations.length === 0 ? (
                    <div className="tree-warning-row">
                      <AlertCircle size={11} />
                      <span>No quotation linked</span>
                      <button type="button"
                        onClick={() => onLink(undefined, hotel.hotel_id, laundry.laundry_id)}>
                        Link now
                      </button>
                    </div>
                  ) : (
                    hotel.linked_quotations.map((quote) => (
                      <div key={quote.id} className="tree-linked-row">
                        <div className="min-w-0 flex-1">
                          <span className="tree-linked-title">
                            {quote.quotation_title || quote.client_name}
                          </span>
                          <span className="tree-linked-sub">
                            {quote.line_items?.length ?? 0} items · {quote.status}
                          </span>
                        </div>
                        <Link to={`/quotations/${quote.id}`} title="View quotation">
                          <Eye size={12} />
                        </Link>
                        <button type="button" title="Unlink from this hotel"
                          onClick={() => onUnlink(quote.id, laundry.laundry_id)}>
                          <Unlink size={12} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <div className="tree-node-links">
                  <Link to={`/gate-passes?search=${encodeURIComponent(hotel.name)}`}>Gate passes</Link>
                  <Link to={`/bills?search=${encodeURIComponent(hotel.name)}`}>Bills</Link>
                  <Link to={`/support/hotels/${hotel.hotel_id}`}>Support entry <ArrowUpRight size={10} /></Link>
                </div>
              </>
            }
            onSelect={onSelect}
          />
        }
      />
    )
  }

  const renderQuotation = (quotation: Quotation, laundry: HierarchyLaundry) => {
    const key = entityNodeKey('quotations', laundry.laundry_id, quotation.id)
    const linked = Boolean(quotation.hotel_id)
    return (
      <TreeBranch key={key} nodeKey={key} selectedKey={selectedKey}
        node={
          <TreeNodeFrame
            nodeKey={key}
            selectedKey={selectedKey}
            tone="quotation"
            icon={<FileText size={15} />}
            eyebrow="Quotation contract"
            title={quotation.client_name}
            subtitle={quotation.quotation_title || 'General Rate Agreement'}
            meta={
              <>
                <Badge tone={linked ? 'success' : 'warning'} dot size="xs">
                  {linked ? 'Linked' : 'Unlinked'}
                </Badge>
                <span>{quotation.line_items?.length ?? 0} item rates</span>
                <span>Tag: {quotation.tag || 'shop'}</span>
              </>
            }
            actions={
              <>
                <Link className="tree-node-link" to={`/quotations/${quotation.id}`}>View</Link>
                <Button variant="ghost" size="xs"
                  onClick={() => onLink(quotation.id, quotation.hotel_id || undefined, laundry.laundry_id)}>
                  <Link2 size={12} /> {linked ? 'Change' : 'Link'}
                </Button>
                {linked && (
                  <Button variant="ghost" size="icon-sm" title="Unlink quotation"
                    onClick={() => onUnlink(quotation.id, laundry.laundry_id)}>
                    <Unlink size={12} />
                  </Button>
                )}
                <Button variant="ghost" size="icon-sm" title="Inspect quotation"
                  onClick={() => onInspect({ type: 'quotation', data: quotation, laundryId: laundry.laundry_id })}>
                  <Eye size={13} />
                </Button>
              </>
            }
            onSelect={onSelect}
          />
        }
      />
    )
  }

  const renderShop = (shop: HierarchyShop, laundry: HierarchyLaundry) => {
    const key = entityNodeKey('shops', laundry.laundry_id, shop.shop_id || shop.id)
    return (
      <TreeBranch key={key} nodeKey={key} selectedKey={selectedKey}
        node={
          <TreeNodeFrame
            nodeKey={key}
            selectedKey={selectedKey}
            tone="shop"
            icon={<span className="tree-emoji">{shop.icon || '🏪'}</span>}
            eyebrow="Connected shop"
            title={shop.name}
            subtitle={`${shop.shop_code || shop.shop_id} · ${shop.location || 'Retail outlet'}`}
            meta={<StatusBadge status={shop.status} />}
            actions={
              <>
                <Button variant="ghost" size="icon-sm" title="Inspect shop"
                  onClick={() => onInspect({ type: 'shop', data: shop, laundryId: laundry.laundry_id })}>
                  <Eye size={13} />
                </Button>
                <Link className="tree-node-link" to={`/support/shops/${shop.shop_id}`}>
                  Support <ArrowUpRight size={10} />
                </Link>
              </>
            }
            detail={<AdminLine users={shop.assigned_users} label="Shop administrators" />}
            onSelect={onSelect}
          />
        }
      />
    )
  }

  const renderUser = (user: HierarchyUser, laundry: HierarchyLaundry) => {
    const key = entityNodeKey('users', laundry.laundry_id, user.auth_id || user.id)
    const initials = (user.user_name || '?').slice(0, 2).toUpperCase()
    return (
      <TreeBranch key={key} nodeKey={key} selectedKey={selectedKey}
        node={
          <TreeNodeFrame
            nodeKey={key}
            selectedKey={selectedKey}
            tone="user"
            icon={<span className="tree-initials">{initials}</span>}
            eyebrow="Laundry personnel"
            title={user.user_name}
            subtitle={`${user.role_id || 'User'} · ${user.auth_id}`}
            meta={
              <>
                <StatusBadge status={user.status} />
                {user.email && <span className="tree-truncate">{user.email}</span>}
              </>
            }
            actions={
              <Button variant="ghost" size="icon-sm" title="Inspect user"
                onClick={() => onInspect({ type: 'user', data: user, laundryId: laundry.laundry_id })}>
                <Eye size={13} />
              </Button>
            }
            onSelect={onSelect}
          />
        }
      />
    )
  }

  const renderCategory = (laundry: HierarchyLaundry, category: TreeCategory) => {
    const key = categoryNodeKey(laundry.laundry_id, category)
    const meta = CATEGORY_META[category]
    const items =
      category === 'hotels'
        ? laundry.hotels
        : category === 'quotations'
          ? laundry.quotations
          : category === 'shops'
            ? laundry.shops
            : laundry.assigned_users
    const expanded = Boolean(expandedNodes[key])
    const emptyCopy = {
      hotels: 'No hotels connected to this tenant yet.',
      quotations: 'No quotations created under this tenant yet.',
      shops: 'No retail shops configured for this tenant.',
      users: 'No staff accounts assigned to this tenant yet.',
    }[category]

    const children = expanded ? (
      items.length === 0 ? (
        <TreeLeaf>{emptyCopy}</TreeLeaf>
      ) : (
        items.map((item) => {
          if (category === 'hotels') return renderHotel(item as HierarchyHotel, laundry)
          if (category === 'quotations') return renderQuotation(item as Quotation, laundry)
          if (category === 'shops') return renderShop(item as HierarchyShop, laundry)
          return renderUser(item as HierarchyUser, laundry)
        })
      )
    ) : null

    return (
      <TreeBranch key={key} nodeKey={key} selectedKey={selectedKey}
        node={
          <TreeNodeFrame
            nodeKey={key}
            selectedKey={selectedKey}
            tone={meta.tone}
            icon={meta.icon}
            eyebrow="Branch"
            title={CATEGORY_LABELS[category]}
            meta={<Badge tone={meta.tone === 'hotels' ? 'success' : meta.tone === 'shops' ? 'warning' : meta.tone === 'users' ? 'info' : 'brand'} size="xs">{items.length}</Badge>}
            actions={
              <>
                <Button variant="ghost" size="icon-sm" title={expanded ? 'Collapse branch' : 'Expand branch'}
                  onClick={() => onToggle(key)}>
                  {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </Button>
                <Link className="tree-node-link" to={meta.route}>{meta.manage}</Link>
              </>
            }
            onSelect={onSelect}
          />
        }
      >
        {children}
      </TreeBranch>
    )
  }

  const renderLaundry = (laundry: HierarchyLaundry) => {
    const key = laundryNodeKey(laundry.laundry_id)
    const expanded = Boolean(expandedNodes[key])
    return (
      <TreeBranch key={key} nodeKey={key} selectedKey={selectedKey}
        node={
          <TreeNodeFrame
            nodeKey={key}
            selectedKey={selectedKey}
            tone="laundry"
            icon={<span className="tree-emoji">{laundry.logo_url ? <img src={laundry.logo_url} alt="" /> : laundry.icon || '🏭'}</span>}
            eyebrow="Laundry tenant"
            title={laundry.name}
            subtitle={`${laundry.laundry_id} · ${laundry.location || 'Central facility'}`}
            meta={
              <>
                <StatusBadge status={laundry.status} />
                <span className="tree-count"><Hotel size={11} /> {laundry.hotels.length}</span>
                <span className="tree-count"><FileText size={11} /> {laundry.quotations.length}</span>
                <span className="tree-count"><Store size={11} /> {laundry.shops.length}</span>
                <span className="tree-count"><Users size={11} /> {laundry.assigned_users.length}</span>
              </>
            }
            actions={
              <>
                <Button variant="ghost" size="icon-sm" title="Inspect tenant"
                  onClick={() => onInspect({ type: 'laundry', data: laundry, laundryId: laundry.laundry_id })}>
                  <Eye size={13} />
                </Button>
                <Button variant="ghost" size="icon-sm" title={expanded ? 'Collapse tenant' : 'Expand tenant'}
                  onClick={() => onToggle(key)}>
                  {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </Button>
                <Button variant="ghost" size="xs" title="Optional support session"
                  onClick={() => onSupportEntry(laundry.laundry_id)}>
                  Support <ArrowUpRight size={11} />
                </Button>
              </>
            }
            detail={
              <div className="tree-truncate">
                {laundry.br_number ? `BR: ${laundry.br_number} · ` : ''}
                Plan: {laundry.subscription_plan || 'Standard'}
              </div>
            }
            onSelect={onSelect}
          />
        }
      >
        {expanded ? CATEGORY_ORDER.map((category) => renderCategory(laundry, category)) : null}
      </TreeBranch>
    )
  }

  const rootExpanded = expandedNodes[ROOT_NODE_KEY] !== false

  return (
    <div className="tree-canvas">
      <div className="tree-canvas-toolbar" data-tree-no-pan>
        <div className="tree-canvas-caption">
          <Move size={13} aria-hidden />
          <span>Drag to pan · Ctrl/⌘ + wheel to zoom</span>
        </div>
        <div className="tree-zoom-controls">
          <Button variant="ghost" size="icon-sm" title="Zoom out" onClick={() => zoomFromCenter(1 / 1.2)}>
            <ZoomOut size={14} />
          </Button>
          <span className="tree-zoom-value">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="icon-sm" title="Zoom in" onClick={() => zoomFromCenter(1.2)}>
            <ZoomIn size={14} />
          </Button>
          <span className="tree-toolbar-divider" aria-hidden />
          <Button variant="ghost" size="xs" onClick={fitToScreen} title="Fit the whole tree on screen">
            <Maximize2 size={13} /> Fit
          </Button>
          <Button variant="ghost" size="xs" onClick={resetView} title="Reset zoom and position">
            <RotateCcw size={13} /> Reset
          </Button>
        </div>
      </div>

      <div
        ref={viewportRef}
        className={cn('tree-viewport', isPanning && 'is-panning')}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        <div
          ref={contentRef}
          className={cn('hierarchy-tree', compact && 'is-compact')}
          style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
        >
          <TreeBranch
            nodeKey={ROOT_NODE_KEY}
            selectedKey={selectedKey}
            node={
              <TreeNodeFrame
                nodeKey={ROOT_NODE_KEY}
                selectedKey={selectedKey}
                tone="root"
                icon={<ShieldCheck size={20} />}
                eyebrow="Root authority"
                title="Platform Super Admin"
                subtitle={data.platform_admin?.user_name || 'LoveLaundry Platform'}
                meta={
                  <>
                    <span>{data.laundries.length} tenants</span>
                    <span>{data.stats.total_hotels} hotels</span>
                    <span>{data.stats.total_quotations} contracts</span>
                  </>
                }
                actions={
                  <>
                    <Button variant="ghost" size="icon-sm" title="Inspect platform administrator"
                      onClick={() => onInspect({ type: 'platform', data: data.platform_admin })}>
                      <Eye size={13} />
                    </Button>
                    <Button variant="ghost" size="icon-sm" title={rootExpanded ? 'Collapse tenants' : 'Expand tenants'}
                      onClick={() => onToggle(ROOT_NODE_KEY)}>
                      {rootExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </Button>
                  </>
                }
                onSelect={onSelect}
              />
            }
          >
            {rootExpanded ? data.laundries.map(renderLaundry) : null}
          </TreeBranch>
        </div>
      </div>
    </div>
  )
}

export default function HierarchyTree(props: HierarchyTreeProps) {
  return <HierarchyTreeCanvas {...props} />
}
