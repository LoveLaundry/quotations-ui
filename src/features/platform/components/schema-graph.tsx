import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  Database,
  Eye,
  Link2,
  Maximize2,
  Move,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import './schema-graph.css'

/* ------------------------------------------------------------------ types */

export interface SchemaField {
  name: string
  type: string
  nullability?: boolean
  sensitive?: boolean
  primary_key?: boolean
  reference?: boolean
  embedded?: boolean
  nested?: string[]
}

export interface SchemaEntity {
  id?: string
  name: string
  connection_id?: string
  engine?: string
  engine_kind?: string
  approx_count?: number | null
  tenant_owned?: boolean
  control_plane?: boolean
  field_count?: number
  index_count?: number
  fields?: SchemaField[]
  truncated_fields?: number
  degree?: number
  schema_available?: boolean
}

export type RelationshipKind = 'foreign_key' | 'reference' | 'embedded'

export interface SchemaRelationship {
  id?: string
  source?: string
  source_entity: string
  source_fields: string[]
  target?: string
  target_entity: string
  target_fields: string[]
  kind?: RelationshipKind | string
  cardinality?: string
  name?: string
  via?: string | null
  nullable?: boolean
  on_delete?: string | null
  on_update?: string | null
}

export interface SchemaConnection {
  id: string
  engine: string
  kind?: string
  role?: string
  status?: string
  masked_url?: string | null
  database?: string | null
  latency_ms?: number | null
  entity_count?: number | null
  inspected?: boolean
}

export interface SchemaGraphData {
  database_id?: string
  engine?: string
  engine_kind?: string
  entities?: SchemaEntity[]
  relationships?: SchemaRelationship[]
  connections?: SchemaConnection[]
  stats?: {
    entities?: number
    relationships?: number
    by_kind?: Record<string, number>
    isolated?: string[]
    isolated_count?: number
    field_count?: number
  }
  duration_ms?: number
  cached?: boolean
  partial?: boolean
  skipped_entities?: string[]
  generated_at?: string
  note?: string
}

/* ---------------------------------------------------------------- layout */

const CARD_W = 272
const GAP_X = 30
const GAP_Y = 32
const MARGIN = 26
const COLS = 3
const BAND_HEAD = 44
const BAND_PAD = 16
const CARD_HEAD = 42
const ROW_H = 18
const CARD_FOOT = 24
const FIELD_PAD = 4
const MORE_H = 14
const MAX_VISIBLE = 6
const BAND_GAP = 34

interface PlacedNode {
  entity: SchemaEntity
  key: string
  x: number
  y: number
  w: number
  h: number
  visible: number
}

interface PlacedBand {
  connection: SchemaConnection
  x: number
  y: number
  w: number
  h: number
  count: number
}

interface Layout {
  width: number
  height: number
  nodes: Map<string, PlacedNode>
  order: PlacedNode[]
  bands: PlacedBand[]
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const nodeKey = (entity: SchemaEntity) => String(entity.id || entity.name)

function visibleFieldCount(entity: SchemaEntity, expanded: boolean, compact: boolean): number {
  const total = entity.fields?.length ?? 0
  if (compact) return 0
  return expanded ? total : Math.min(total, MAX_VISIBLE)
}

function cardHeight(entity: SchemaEntity, expanded: boolean, compact: boolean): number {
  if (compact) return CARD_HEAD + CARD_FOOT
  const visible = visibleFieldCount(entity, expanded, compact)
  const total = entity.fields?.length ?? 0
  const more = total > visible ? MORE_H : 0
  return CARD_HEAD + FIELD_PAD * 2 + visible * ROW_H + more + CARD_FOOT
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

function buildLayout(
  data: SchemaGraphData,
  connections: SchemaConnection[],
  expanded: Set<string>,
  compact: boolean,
  offsets: Record<string, { x: number; y: number }>,
): Layout {
  const entities = data.entities ?? []
  const groups = new Map<string, SchemaEntity[]>()
  for (const entity of entities) {
    const key = entity.connection_id || 'primary'
    const bucket = groups.get(key)
    if (bucket) bucket.push(entity)
    else groups.set(key, [entity])
  }

  const orderedConnections = [...connections]
  for (const key of groups.keys()) {
    if (!orderedConnections.some((c) => c.id === key)) {
      orderedConnections.push({ id: key, engine: key, kind: 'unknown', role: 'primary' })
    }
  }
  if (orderedConnections.length === 0 && entities.length > 0) {
    orderedConnections.push({ id: 'primary', engine: data.engine || 'database', kind: data.engine_kind })
  }

  const bandWidth = COLS * CARD_W + (COLS - 1) * GAP_X + BAND_PAD * 2
  const width = MARGIN * 2 + bandWidth
  const nodes = new Map<string, PlacedNode>()
  const order: PlacedNode[] = []
  const bands: PlacedBand[] = []
  let cursorY = MARGIN

  for (const connection of orderedConnections) {
    const group = groups.get(connection.id) ?? []
    const bandX = MARGIN
    const innerX = bandX + BAND_PAD
    const contentTop = cursorY + BAND_HEAD + BAND_PAD
    let rowTop = contentTop
    const rows = chunk(group, COLS)

    rows.forEach((row) => {
      const heights = row.map((entity) =>
        cardHeight(entity, expanded.has(nodeKey(entity)), compact),
      )
      const rowH = Math.max(...heights, 76)
      row.forEach((entity, column) => {
        const key = nodeKey(entity)
        const offset = offsets[key] ?? { x: 0, y: 0 }
        const placed: PlacedNode = {
          entity,
          key,
          x: innerX + column * (CARD_W + GAP_X) + offset.x,
          y: rowTop + offset.y,
          w: CARD_W,
          h: cardHeight(entity, expanded.has(key), compact),
          visible: visibleFieldCount(entity, expanded.has(key), compact),
        }
        nodes.set(key, placed)
        order.push(placed)
      })
      rowTop += rowH + GAP_Y
    })

    const contentH = rows.length > 0 ? rowTop - GAP_Y - contentTop : 24
    const bandH = BAND_HEAD + BAND_PAD * 2 + Math.max(contentH, 24)
    bands.push({ connection, x: bandX, y: cursorY, w: bandWidth, h: bandH, count: group.length })
    cursorY += bandH + BAND_GAP
  }

  return {
    width,
    height: Math.max(cursorY - BAND_GAP + MARGIN, 300),
    nodes,
    order,
    bands,
  }
}

function portOffsetY(placed: PlacedNode, fieldName?: string): number {
  const fields = placed.entity.fields ?? []
  const index = fieldName ? fields.findIndex((f) => f.name === fieldName) : -1
  if (index >= 0 && index < placed.visible) {
    return CARD_HEAD + FIELD_PAD + index * ROW_H + ROW_H / 2
  }
  return CARD_HEAD / 2
}

interface EdgeGeometry {
  d: string
  midX: number
  midY: number
  labelX: number
  labelY: number
}

function edgeGeometry(source: PlacedNode, target: PlacedNode, sourceField?: string, targetField?: string): EdgeGeometry {
  const scx = source.x + source.w / 2
  const scy = source.y + source.h / 2
  const tcx = target.x + target.w / 2
  const tcy = target.y + target.h / 2
  const dx = tcx - scx
  const dy = tcy - scy

  let sx: number
  let sy: number
  let tx: number
  let ty: number
  let c1x: number
  let c1y: number
  let c2x: number
  let c2y: number

  if (Math.abs(dx) >= Math.abs(dy) * 0.9) {
    const direction = dx >= 0 ? 1 : -1
    sx = direction > 0 ? source.x + source.w : source.x
    sy = source.y + portOffsetY(source, sourceField)
    tx = direction > 0 ? target.x : target.x + target.w
    ty = target.y + portOffsetY(target, targetField)
    const offset = clamp(Math.abs(tx - sx) * 0.42, 36, 150)
    c1x = sx + direction * offset
    c1y = sy
    c2x = tx - direction * offset
    c2y = ty
  } else {
    const direction = dy >= 0 ? 1 : -1
    sx = source.x + source.w / 2
    sy = direction > 0 ? source.y + source.h : source.y
    tx = target.x + target.w / 2
    ty = direction > 0 ? target.y : target.y + target.h
    const offset = clamp(Math.abs(ty - sy) * 0.4, 28, 130)
    c1x = sx
    c1y = sy + direction * offset
    c2x = tx
    c2y = ty - direction * offset
  }

  return {
    d: `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`,
    midX: (sx + tx) / 2,
    midY: (sy + ty) / 2 - 6,
    labelX: (c1x + c2x) / 2,
    labelY: (c1y + c2y) / 2,
  }
}

const KIND_LABEL: Record<string, string> = {
  foreign_key: 'declared FK',
  reference: 'reference',
  embedded: 'embedded',
}

const KIND_COLOR: Record<string, string> = {
  foreign_key: '#16a34a',
  reference: '#7c3aed',
  embedded: '#d97706',
}

function relationKind(rel: SchemaRelationship): RelationshipKind {
  const kind = String(rel.kind || 'reference')
  if (kind === 'foreign_key' || kind === 'embedded') return kind
  return 'reference'
}

function engineIconKind(engine?: string, kind?: string): 'doc' | 'rel' {
  if (kind === 'document') return 'doc'
  const value = (engine || '').toLowerCase()
  if (['mongodb', 'mongo', 'firestore', 'couchdb', 'dynamodb', 'cosmosdb', 'documentdb'].includes(value)) return 'doc'
  return 'rel'
}

function statusTone(status?: string): string {
  const value = (status || '').toLowerCase()
  if (value === 'ok' || value === 'healthy' || value === 'active') return 'ok'
  if (value === 'configured' || value === 'unknown' || value === 'not_probed') return 'warn'
  if (value === 'error' || value === 'down' || value === 'failed') return 'err'
  return 'warn'
}

function countLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`
  return String(value)
}

/* ------------------------------------------------------------- component */

export interface SchemaGraphProps {
  data: SchemaGraphData
  onOpenEntity?: (name: string) => void
  onRefresh?: () => void
  refreshing?: boolean
}

export function SchemaGraph({ data, onOpenEntity, onRefresh, refreshing }: SchemaGraphProps) {
  const entities = useMemo(() => data.entities ?? [], [data.entities])
  const relationships = useMemo(() => data.relationships ?? [], [data.relationships])
  const connections = useMemo(() => {
    if (data.connections && data.connections.length > 0) return data.connections
    const engines = new Set(entities.map((e) => e.connection_id || 'primary'))
    return [...engines].map<SchemaConnection>((id) => ({
      id,
      engine: (entities.find((e) => (e.connection_id || 'primary') === id)?.engine) || data.engine || id,
      kind: data.engine_kind,
      role: 'primary',
    }))
  }, [data.connections, data.engine, data.engine_kind, entities])

  const viewportRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(0.85)
  const [pan, setPan] = useState({ x: 24, y: 24 })
  const [isPanning, setIsPanning] = useState(false)
  const panRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null)
  const dragRef = useRef<{ key: string; x: number; y: number; baseX: number; baseY: number; moved: boolean } | null>(null)

  const [query, setQuery] = useState('')
  const [kinds, setKinds] = useState<Record<RelationshipKind, boolean>>({
    foreign_key: true,
    reference: true,
    embedded: true,
  })
  const [compact, setCompact] = useState(false)
  const [hideIsolated, setHideIsolated] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [offsets, setOffsets] = useState<Record<string, { x: number; y: number }>>({})
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [hoverEdge, setHoverEdge] = useState<string | null>(null)

  const normalizedQuery = query.trim().toLowerCase()

  const connectedKeys = useMemo(() => {
    const set = new Set<string>()
    for (const rel of relationships) {
      set.add(rel.source || `${data.engine || 'primary'}:${rel.source_entity}`)
      set.add(rel.target || `${data.engine || 'primary'}:${rel.target_entity}`)
    }
    return set
  }, [relationships, data.engine])

  const visibleEntities = useMemo(() => {
    if (!hideIsolated) return entities
    return entities.filter((entity) => {
      const key = nodeKey(entity)
      return connectedKeys.has(key) || entity.degree === undefined || entity.degree > 0
    })
  }, [entities, hideIsolated, connectedKeys])

  const layout = useMemo(
    () => buildLayout({ ...data, entities: visibleEntities }, connections, expanded, compact, offsets),
    [data, visibleEntities, connections, expanded, compact, offsets],
  )

  const matchKeys = useMemo(() => {
    if (!normalizedQuery) return null
    const set = new Set<string>()
    for (const entity of visibleEntities) {
      const key = nodeKey(entity)
      const fieldHit = (entity.fields ?? []).some((field) => field.name.toLowerCase().includes(normalizedQuery))
      if (entity.name.toLowerCase().includes(normalizedQuery) || fieldHit) set.add(key)
    }
    // keep one hop of context around matches so the diagram stays readable
    for (const rel of relationships) {
      const source = rel.source || `${data.engine || 'primary'}:${rel.source_entity}`
      const target = rel.target || `${data.engine || 'primary'}:${rel.target_entity}`
      if (set.has(source)) set.add(target)
      if (set.has(target)) set.add(source)
    }
    return set
  }, [normalizedQuery, visibleEntities, relationships, data.engine])

  const activeKey = hoverKey || selectedKey
  const neighbours = useMemo(() => {
    if (!activeKey) return null
    const set = new Set<string>([activeKey])
    for (const rel of relationships) {
      const source = rel.source || `${data.engine || 'primary'}:${rel.source_entity}`
      const target = rel.target || `${data.engine || 'primary'}:${rel.target_entity}`
      if (source === activeKey) set.add(target)
      if (target === activeKey) set.add(source)
    }
    return set
  }, [activeKey, relationships, data.engine])

  const stats = useMemo(() => {
    const byKind: Record<string, number> = data.stats?.by_kind ?? {}
    return {
      entities: entities.length,
      relationships: relationships.length,
      declared: byKind.foreign_key ?? relationships.filter((r) => relationKind(r) === 'foreign_key').length,
      references: byKind.reference ?? relationships.filter((r) => relationKind(r) === 'reference').length,
      embedded: byKind.embedded ?? relationships.filter((r) => relationKind(r) === 'embedded').length,
      isolated: data.stats?.isolated_count ?? Math.max(0, entities.length - connectedKeys.size),
    }
  }, [data.stats, entities.length, relationships, connectedKeys.size])

  const selected = selectedKey ? layout.nodes.get(selectedKey) : undefined

  /* ------------------------------------------------------- view controls */

  const fitToScreen = useCallback(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const availableWidth = Math.max(viewport.clientWidth - 56, 260)
    const availableHeight = Math.max(viewport.clientHeight - 56, 260)
    const scale = clamp(
      Math.min(availableWidth / Math.max(layout.width, 1), availableHeight / Math.max(layout.height, 1)),
      0.22,
      1,
    )
    setZoom(scale)
    setPan({
      x: (viewport.clientWidth - layout.width * scale) / 2,
      y: (viewport.clientHeight - layout.height * scale) / 2,
    })
  }, [layout.width, layout.height])

  const zoomAt = useCallback(
    (nextZoom: number, clientX: number, clientY: number) => {
      const viewport = viewportRef.current
      if (!viewport) return
      const bounded = clamp(nextZoom, 0.2, 2.2)
      const rect = viewport.getBoundingClientRect()
      const pointX = clientX - rect.left
      const pointY = clientY - rect.top
      const worldX = (pointX - pan.x) / zoom
      const worldY = (pointY - pan.y) / zoom
      setPan({ x: pointX - worldX * bounded, y: pointY - worldY * bounded })
      setZoom(bounded)
    },
    [pan, zoom],
  )

  const zoomFromCenter = (factor: number) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    zoomAt(zoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2)
  }

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.ctrlKey || event.metaKey) {
        zoomAt(zoom * Math.exp(-event.deltaY * 0.002), event.clientX, event.clientY)
      } else {
        setPan((current) => ({ x: current.x - event.deltaX, y: current.y - event.deltaY }))
      }
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [zoomAt, zoom])

  const fittedSignature = useRef('')
  useEffect(() => {
    const signature = `${visibleEntities.length}:${layout.width}:${layout.height}:${compact}:${hideIsolated}`
    if (fittedSignature.current === signature) return
    fittedSignature.current = signature
    const frame = requestAnimationFrame(() => fitToScreen())
    return () => cancelAnimationFrame(frame)
  }, [visibleEntities.length, layout.width, layout.height, compact, hideIsolated, fitToScreen])

  /* --------------------------------------------------------------- panning */

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target
    if (target instanceof Element && target.closest('[data-sg-node="true"], button, a, input')) return
    panRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
    setIsPanning(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const panning = panRef.current
    if (panning) {
      setPan({
        x: panning.panX + event.clientX - panning.x,
        y: panning.panY + event.clientY - panning.y,
      })
    }
  }

  const endPan = () => {
    panRef.current = null
    setIsPanning(false)
  }

  /* ---------------------------------------------------------- node drag */

  const startNodeDrag = (event: ReactPointerEvent<HTMLDivElement>, key: string) => {
    if (event.button !== 0) return
    const target = event.target
    if (target instanceof Element && target.closest('button, a, input')) return
    event.stopPropagation()
    const base = offsets[key] ?? { x: 0, y: 0 }
    dragRef.current = { key, x: event.clientX, y: event.clientY, baseX: base.x, baseY: base.y, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const moveNodeDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const dx = (event.clientX - drag.x) / zoom
    const dy = (event.clientY - drag.y) / zoom
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return
    drag.moved = true
    setOffsets((current) => ({
      ...current,
      [drag.key]: { x: drag.baseX + dx, y: drag.baseY + dy },
    }))
  }

  const endNodeDrag = () => {
    const drag = dragRef.current
    dragRef.current = null
    if (drag && !drag.moved) setSelectedKey(drag.key)
  }

  /* ------------------------------------------------------------ rendering */

  const edgeList = useMemo(() => {
    const list: Array<{
      id: string
      rel: SchemaRelationship
      kind: RelationshipKind
      geometry: EdgeGeometry
      source: PlacedNode
      target: PlacedNode
    }> = []
    for (let index = 0; index < relationships.length; index += 1) {
      const rel = relationships[index]
      const kind = relationKind(rel)
      if (!kinds[kind]) continue
      const sourceId = rel.source || `${data.engine || 'primary'}:${rel.source_entity}`
      const targetId = rel.target || `${data.engine || 'primary'}:${rel.target_entity}`
      if (sourceId === targetId) continue
      const source = layout.nodes.get(sourceId)
      const target = layout.nodes.get(targetId)
      if (!source || !target) continue
      list.push({
        id: rel.id || `${sourceId}->${targetId}-${index}`,
        rel,
        kind,
        geometry: edgeGeometry(source, target, rel.source_fields?.[0], rel.target_fields?.[0]),
        source,
        target,
      })
    }
    return list
  }, [relationships, kinds, layout.nodes, data.engine])

  const relsByEntity = useMemo(() => {
    const outgoing = new Map<string, SchemaRelationship[]>()
    const incoming = new Map<string, SchemaRelationship[]>()
    for (const rel of relationships) {
      const sourceId = rel.source || `${data.engine || 'primary'}:${rel.source_entity}`
      const targetId = rel.target || `${data.engine || 'primary'}:${rel.target_entity}`
      const outList = outgoing.get(sourceId)
      if (outList) outList.push(rel)
      else outgoing.set(sourceId, [rel])
      const inList = incoming.get(targetId)
      if (inList) inList.push(rel)
      else incoming.set(targetId, [rel])
    }
    return { outgoing, incoming }
  }, [relationships, data.engine])

  const focusNode = (key: string) => {
    const placed = layout.nodes.get(key)
    const viewport = viewportRef.current
    if (!placed || !viewport) return
    const nextZoom = clamp(Math.max(zoom, 0.75), 0.3, 1.4)
    setZoom(nextZoom)
    setPan({
      x: viewport.clientWidth / 2 - (placed.x + placed.w / 2) * nextZoom,
      y: viewport.clientHeight / 2 - (placed.y + placed.h / 2) * nextZoom,
    })
    setSelectedKey(key)
  }

  const toggleExpanded = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleKind = (kind: RelationshipKind) => {
    setKinds((current) => ({ ...current, [kind]: !current[kind] }))
  }

  const empty = visibleEntities.length === 0

  return (
    <div className={`sg-root ${selected ? 'has-details' : ''}`}>
      {data.partial && (
        <div className="sg-partial">
          <strong>Partial scan.</strong>{' '}
          {data.skipped_entities && data.skipped_entities.length > 0
            ? `${data.skipped_entities.length} entities were not described within the time budget (${data.skipped_entities.slice(0, 5).join(', ')}${data.skipped_entities.length > 5 ? '…' : ''}).`
            : 'Some entities were skipped to keep the request inside its time budget.'}{' '}
          Press <em>Rescan</em> to continue.
        </div>
      )}
      <div className="sg-toolbar">
        <label className="sg-search">
          <Search size={13} aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find entity or field"
            aria-label="Find entity or field"
          />
          {query && (
            <button type="button" className="sg-btn" style={{ height: 20, padding: '0 5px' }} onClick={() => setQuery('')} aria-label="Clear search">
              <X size={11} />
            </button>
          )}
        </label>

        <button type="button" className={`sg-chip ${kinds.foreign_key ? 'is-on' : 'is-off'}`} onClick={() => toggleKind('foreign_key')} title="Toggle declared foreign keys">
          <span className="sg-dot fk" /> FK {stats.declared}
        </button>
        <button type="button" className={`sg-chip ${kinds.reference ? 'is-on' : 'is-off'}`} onClick={() => toggleKind('reference')} title="Toggle inferred references (document engines)">
          <span className="sg-dot ref" /> Reference {stats.references}
        </button>
        <button type="button" className={`sg-chip ${kinds.embedded ? 'is-on' : 'is-off'}`} onClick={() => toggleKind('embedded')} title="Toggle embedded / composed documents">
          <span className="sg-dot emb" /> Embedded {stats.embedded}
        </button>

        <span className="sg-spacer" />

        <span className="sg-stat"><b>{stats.entities}</b> entities</span>
        <span className="sg-stat"><b>{stats.relationships}</b> links</span>
        <span className="sg-stat"><b>{stats.isolated}</b> unlinked</span>
        {data.duration_ms !== undefined && (
          <span className="sg-stat">
            {data.cached ? 'cached' : `scanned in ${Math.round(Number(data.duration_ms))} ms`}
          </span>
        )}

        <button
          type="button"
          className={`sg-btn ${hideIsolated ? 'is-active' : ''}`}
          onClick={() => setHideIsolated((value) => !value)}
          title="Hide entities without any discovered link"
        >
          <Link2 size={12} /> {hideIsolated ? 'Linked only' : 'All'}
        </button>
        <button
          type="button"
          className={`sg-btn ${compact ? 'is-active' : ''}`}
          onClick={() => setCompact((value) => !value)}
          title="Collapse field lists to fit large schemas"
        >
          <Move size={12} /> {compact ? 'Fields off' : 'Fields on'}
        </button>
        {onRefresh && (
          <button type="button" className="sg-btn" onClick={onRefresh} disabled={refreshing} title="Re-scan the schema">
            <RefreshCw size={12} className={refreshing ? 'sg-spin' : undefined} /> {refreshing ? 'Scanning…' : 'Rescan'}
          </button>
        )}
        <div className="sg-zoom">
          <button type="button" className="sg-btn" style={{ border: 0 }} onClick={() => zoomFromCenter(1 / 1.2)} aria-label="Zoom out"><ZoomOut size={12} /></button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" className="sg-btn" style={{ border: 0 }} onClick={() => zoomFromCenter(1.2)} aria-label="Zoom in"><ZoomIn size={12} /></button>
        </div>
        <button type="button" className="sg-btn" onClick={fitToScreen} title="Fit diagram to view"><Maximize2 size={12} /> Fit</button>
        <button
          type="button"
          className="sg-btn"
          onClick={() => {
            setOffsets({})
            setPan({ x: 24, y: 24 })
            setZoom(1)
            setSelectedKey(null)
          }}
          title="Reset layout"
        >
          <RotateCcw size={12} />
        </button>
      </div>

      <div
        ref={viewportRef}
        className={`sg-viewport ${isPanning ? 'is-panning' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        role="application"
        aria-label="Database schema relationship diagram"
      >
        {data.engine_kind === 'document' && (
          <div className="sg-hint">
            <Database size={11} aria-hidden /> Document engine: links inferred from reference fields, arrays and embedded documents
          </div>
        )}

        <div
          className="sg-stage"
          style={{ width: layout.width, height: layout.height, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          {layout.bands.map((band) => {
            const iconKind = engineIconKind(band.connection.engine, band.connection.kind || data.engine_kind)
            return (
              <div
                key={`band-${band.connection.id}`}
                className="sg-band"
                style={{ left: band.x, top: band.y, width: band.w, height: band.h }}
              >
                <div className="sg-band-head">
                  <span className="sg-band-title">
                    <Database size={13} aria-hidden /> {band.connection.engine || 'database'}
                  </span>
                  <span className={`sg-band-pill ${iconKind === 'doc' ? 'doc' : 'rel'}`}>
                    {iconKind === 'doc' ? 'document' : 'relational'}
                  </span>
                  {band.connection.database && <span>{band.connection.database}</span>}
                  {band.connection.masked_url && <span className="sg-band-url">{band.connection.masked_url}</span>}
                  <span className={`sg-band-pill ${statusTone(band.connection.status)}`}>
                    {band.connection.status || 'unknown'}
                  </span>
                  {band.connection.latency_ms !== null && band.connection.latency_ms !== undefined && (
                    <span>{Math.round(Number(band.connection.latency_ms))} ms</span>
                  )}
                  <span style={{ marginLeft: 'auto' }}>
                    {band.count} {band.count === 1 ? 'entity' : 'entities'}
                  </span>
                </div>
                {band.count === 0 && (
                  <div style={{ position: 'absolute', left: 16, top: BAND_HEAD + 10, fontSize: 11 }}>
                    {band.connection.inspected === false
                      ? 'Configured connection - schema browsing runs against the primary engine only.'
                      : 'No entities discovered in this connection.'}
                  </div>
                )}
              </div>
            )
          })}

          <svg className="sg-edges" width={layout.width} height={layout.height} aria-hidden>
            <defs>
              <marker id="sg-arrow-fk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,1 L9,5 L0,9 z" fill={KIND_COLOR.foreign_key} />
              </marker>
              <marker id="sg-arrow-ref" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,1 L9,5 L0,9 z" fill={KIND_COLOR.reference} />
              </marker>
              <marker id="sg-arrow-emb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,1 L9,5 L0,9 z" fill={KIND_COLOR.embedded} />
              </marker>
              <marker id="sg-diamond" viewBox="0 0 12 12" refX="1" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M1,6 L6,2 L11,6 L6,10 z" fill="#fff" stroke={KIND_COLOR.embedded} strokeWidth="1.2" />
              </marker>
            </defs>
            {edgeList.map((edge) => {
              const sourceId = edge.source.key
              const targetId = edge.target.key
              const relatedToActive = !activeKey || sourceId === activeKey || targetId === activeKey
              const matchState = matchKeys
                ? matchKeys.has(sourceId) || matchKeys.has(targetId)
                : true
              const faded = !relatedToActive || !matchState
              const hover = hoverEdge === edge.id
              const marker =
                edge.kind === 'foreign_key' ? 'sg-arrow-fk' : edge.kind === 'embedded' ? 'sg-arrow-emb' : 'sg-arrow-ref'
              return (
                <g
                  key={edge.id}
                  className={`sg-edge kind-${edge.kind} ${hover ? 'is-hover' : ''} ${faded ? 'is-faded' : ''}`}
                  onMouseEnter={() => setHoverEdge(edge.id)}
                  onMouseLeave={() => setHoverEdge(null)}
                >
                  <path
                    className="sg-line"
                    d={edge.geometry.d}
                    markerEnd={`url(#${marker})`}
                    markerStart={edge.kind === 'embedded' ? 'url(#sg-diamond)' : undefined}
                  />
                  <path
                    d={edge.geometry.d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    style={{ pointerEvents: 'stroke', cursor: 'help' }}
                  >
                    <title>
                      {`${edge.rel.source_entity}.${(edge.rel.source_fields || []).join(',')} → ${edge.rel.target_entity}.${(edge.rel.target_fields || []).join(',')} · ${KIND_LABEL[edge.kind]}${edge.rel.cardinality ? ` · ${edge.rel.cardinality}` : ''}${edge.rel.via ? ` · via ${edge.rel.via}` : ''}`}
                    </title>
                  </path>
                  {hover && (
                    <>
                      <rect
                        className="sg-edge-badge"
                        x={edge.geometry.labelX - 62}
                        y={edge.geometry.labelY - 9}
                        width={124}
                        height={16}
                        rx={5}
                      />
                      <text className="sg-edge-label" x={edge.geometry.labelX} y={edge.geometry.labelY + 3} textAnchor="middle">
                        {`${(edge.rel.source_fields || []).join(',') || '—'}${edge.rel.cardinality ? ` · ${edge.rel.cardinality}` : ''}`.slice(0, 34)}
                      </text>
                    </>
                  )}
                </g>
              )
            })}
          </svg>

          {layout.order.map((placed) => {
            const entity = placed.entity
            const key = placed.key
            const fields = entity.fields ?? []
            const shown = placed.visible > 0 ? fields.slice(0, placed.visible) : []
            const remaining = fields.length - shown.length
            const isSelected = selectedKey === key
            const isActive = activeKey === key
            const related = !activeKey || (neighbours ? neighbours.has(key) : true)
            const matches = matchKeys ? matchKeys.has(key) : true
            const classes = [
              'sg-card',
              entity.tenant_owned ? 'is-tenant' : '',
              entity.control_plane ? 'is-control' : '',
              isSelected ? 'is-selected' : '',
              isActive && !isSelected ? 'is-active' : '',
              !related ? 'is-dim' : '',
              !matches ? 'is-faded' : '',
              dragRef.current?.key === key && dragRef.current?.moved ? 'is-dragging' : '',
            ]
              .filter(Boolean)
              .join(' ')

            return (
              <div
                key={key}
                className={classes}
                data-sg-node="true"
                style={{ left: placed.x, top: placed.y, width: placed.w, height: placed.h }}
                onPointerDown={(event) => startNodeDrag(event, key)}
                onPointerMove={moveNodeDrag}
                onPointerUp={endNodeDrag}
                onPointerCancel={() => { dragRef.current = null }}
                onPointerEnter={() => setHoverKey(key)}
                onPointerLeave={() => setHoverKey(null)}
                onDoubleClick={() => focusNode(key)}
                onFocus={() => setSelectedKey(key)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setSelectedKey(key)
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`${entity.name}: ${fields.length} fields, ${entity.degree ?? 0} links`}
                title={`${entity.name} · ${fields.length} fields · ${entity.approx_count ?? 'unknown'} approx rows`}
              >
                <div className="sg-card-head">
                  <span className="sg-card-name">{entity.name}</span>
                  <span className="sg-card-count">{countLabel(entity.approx_count)}</span>
                </div>
                {!compact && (
                  <div className="sg-fields">
                    {shown.length === 0 ? (
                      <div className="sg-card-empty">schema unavailable</div>
                    ) : (
                      shown.map((field) => {
                        const marker = field.primary_key
                          ? 'PK'
                          : field.reference
                            ? 'FK'
                            : field.embedded
                              ? 'DOC'
                              : ''
                        return (
                          <div key={field.name} className={`sg-field ${field.sensitive ? 'is-sensitive' : ''}`}>
                            <span className={`sg-key ${field.primary_key ? 'pk' : field.reference ? 'fk' : field.embedded ? 'ref' : ''}`}>{marker}</span>
                            <span className="sg-fname">
                              {field.name}
                              {field.sensitive ? ' ••••' : ''}
                              {field.embedded && field.nested && field.nested.length > 0 && (
                                <span className="sg-nested"> {'{'} {field.nested.slice(0, 3).join(', ')}{field.nested.length > 3 ? '…' : ''} {'}'}</span>
                              )}
                            </span>
                            <span className="sg-ftype">{field.type}</span>
                          </div>
                        )
                      })
                    )}
                    {remaining > 0 && (
                      <button
                        type="button"
                        className="sg-more"
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleExpanded(key)
                        }}
                      >
                        +{remaining} more fields — show all
                      </button>
                    )}
                    {remaining <= 0 && fields.length > MAX_VISIBLE && (
                      <button
                        type="button"
                        className="sg-more"
                        onClick={(event) => {
                          event.stopPropagation()
                          toggleExpanded(key)
                        }}
                      >
                        collapse field list
                      </button>
                    )}
                  </div>
                )}
                <div className="sg-card-foot">
                  <span>{entity.tenant_owned ? 'tenant' : entity.control_plane ? 'control' : 'system'}</span>
                  <span className="sg-sep">·</span>
                  <span>{entity.field_count ?? fields.length}f</span>
                  {entity.index_count ? (
                    <>
                      <span className="sg-sep">·</span>
                      <span>{entity.index_count} idx</span>
                    </>
                  ) : null}
                  <span className="sg-degree">{entity.degree ?? 0} links</span>
                </div>
              </div>
            )
          })}
        </div>

        {empty && (
          <div className="sg-empty">
            <Database size={22} aria-hidden />
            <strong>No entities to diagram</strong>
            <span>{hideIsolated ? 'Every entity is unlinked - switch “Linked only” off to see them all.' : 'The inspector returned no tables or collections for this database.'}</span>
          </div>
        )}

        <div className="sg-legend">
          <span><i /> declared FK</span>
          <span><i className="ref" /> reference</span>
          <span><i className="emb" /> embedded</span>
          <span><b>PK</b> primary key</span>
          <span><b>FK</b> foreign key</span>
          <span>drag node to move · wheel to pan · ctrl+wheel to zoom</span>
        </div>
      </div>

      {selected && (
        <aside className="sg-details" aria-label={`Details for ${selected.entity.name}`}>
          <div className="sg-details-head">
            <div className="sg-details-title">
              <h3>{selected.entity.name}</h3>
              <p>
                {selected.entity.engine || data.engine} · {selected.entity.approx_count ?? 'unknown'} approx rows · {selected.entity.fields?.length ?? 0} fields
              </p>
            </div>
            <button type="button" className="sg-btn" onClick={() => setSelectedKey(null)} aria-label="Close details"><X size={12} /></button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            <span className="sg-pill">{selected.entity.tenant_owned ? 'tenant-owned' : selected.entity.control_plane ? 'control-plane' : 'system'}</span>
            <span className="sg-pill">{engineIconKind(selected.entity.engine, selected.entity.engine_kind || data.engine_kind) === 'doc' ? 'document' : 'relational'}</span>
            <span className="sg-pill">{selected.entity.degree ?? 0} links</span>
            {selected.entity.index_count ? <span className="sg-pill">{selected.entity.index_count} indexes</span> : null}
          </div>

          <div className="sg-details-actions">
            <button type="button" className="sg-btn" onClick={() => focusNode(selected.key)}><Maximize2 size={12} /> Center</button>
            {onOpenEntity && (
              <button type="button" className="sg-btn" onClick={() => onOpenEntity(selected.entity.name)}><Eye size={12} /> Open rows</button>
            )}
            <button type="button" className="sg-btn" onClick={() => toggleExpanded(selected.key)}>
              {expanded.has(selected.key) ? 'Collapse' : 'All fields'}
            </button>
          </div>

          <div className="sg-details-section">
            <h4>Fields</h4>
            <table className="sg-dtable">
              <thead>
                <tr><th>Key</th><th>Name</th><th>Type</th></tr>
              </thead>
              <tbody>
                {(selected.entity.fields ?? []).map((field) => (
                  <tr key={field.name}>
                    <td className="muted">
                      {field.primary_key ? 'PK' : field.reference ? 'FK' : field.embedded ? 'DOC' : ''}
                    </td>
                    <td className={`mono ${field.sensitive ? 'sens' : ''}`}>
                      {field.name}{field.sensitive ? ' ••••' : ''}
                      {field.embedded && field.nested && field.nested.length > 0 && (
                        <span className="muted"> {'{'} {field.nested.join(', ')} {'}'}</span>
                      )}
                    </td>
                    <td className="mono muted">
                      {field.type}
                      {field.nullability === false ? ' · not null' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="sg-details-section">
            <h4>Outgoing ({(relsByEntity.outgoing.get(selected.key) ?? []).length})</h4>
            {(relsByEntity.outgoing.get(selected.key) ?? []).length === 0 ? (
              <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted, #666)' }}>No outgoing references.</p>
            ) : (
              (relsByEntity.outgoing.get(selected.key) ?? []).map((rel, index) => (
                <div key={`out-${index}`} className="sg-rel-row">
                  <span className="sg-rel-dir">→</span>
                  <span className="sg-rel-body">
                    <span className="sg-rel-target">{rel.target_entity}</span>
                    <span className="sg-rel-meta">
                      {(rel.source_fields || []).join(', ') || '—'} → {(rel.target_fields || []).join(', ') || '—'}
                      {rel.via ? ` · via ${rel.via}` : ''}
                      {rel.cardinality ? ` · ${rel.cardinality}` : ''}
                    </span>
                  </span>
                  <span className={`sg-rel-kind k-${relationKind(rel)}`}>{relationKind(rel) === 'foreign_key' ? 'FK' : relationKind(rel) === 'embedded' ? 'DOC' : 'REF'}</span>
                </div>
              ))
            )}
          </div>

          <div className="sg-details-section">
            <h4>Incoming ({(relsByEntity.incoming.get(selected.key) ?? []).length})</h4>
            {(relsByEntity.incoming.get(selected.key) ?? []).length === 0 ? (
              <p style={{ margin: 0, fontSize: 11, color: 'var(--text-muted, #666)' }}>No incoming references.</p>
            ) : (
              (relsByEntity.incoming.get(selected.key) ?? []).map((rel, index) => (
                <div key={`in-${index}`} className="sg-rel-row">
                  <span className="sg-rel-dir">←</span>
                  <span className="sg-rel-body">
                    <span className="sg-rel-target">{rel.source_entity}</span>
                    <span className="sg-rel-meta">
                      {(rel.source_fields || []).join(', ') || '—'} → {(rel.target_fields || []).join(', ') || '—'}
                      {rel.via ? ` · via ${rel.via}` : ''}
                    </span>
                  </span>
                  <span className={`sg-rel-kind k-${relationKind(rel)}`}>{relationKind(rel) === 'foreign_key' ? 'FK' : relationKind(rel) === 'embedded' ? 'DOC' : 'REF'}</span>
                </div>
              ))
            )}
          </div>

          <p style={{ margin: '12px 0 0', fontSize: 10.5, color: 'var(--text-muted, #666)' }}>
            Metadata only - document values are never read; sensitive field names are masked.
          </p>
        </aside>
      )}
    </div>
  )
}

export default SchemaGraph
