import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { Database, Radio, ShieldCheck, Users, Activity, RefreshCw, Search, Clock3, Sparkles } from 'lucide-react'
import { PageHeader } from '../../../components/ui/page-header'
import { Badge } from '../../../components/ui/badge'
import authApi from '../../../api/auth-api'
import { getActiveToken } from '../../../lib/auth-token'
import { useAuth } from '../../../context/AuthContext'

const BANNER = 'Platform admin: cross-tenant view. All access is logged.'

type ConnectionItem = {
  db_type?: string
  engine?: string
  role?: string
  status?: string
  url?: string
  masked_url?: string
  latency_ms?: number
  pool?: unknown
  sync_lag?: unknown
}

type EntityItem = {
  name: string
  approx_count?: number | null
  tenant_owned?: boolean
  control_plane?: boolean
}

type AuditItem = {
  ts?: string
  time?: string
  action?: string
  admin_id?: string
  entity?: string
  tenant_id?: string
  ip?: string
  row_counts?: unknown
}

type LiveEvent = AuditItem & { id?: string }

function fmtTime(v?: string) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleTimeString()
}

function masked(url?: string) {
  return url || '••••'
}

type MfaStatusSnapshot = { mfa_required?: boolean; mfa_verified?: boolean; enrolled?: boolean }

function describeAdminError(error: unknown, mfa?: MfaStatusSnapshot, source = 'request'): string {
  const err = error as { response?: { status?: number; headers?: Record<string, string> }; message?: string }
  const status = err?.response?.status
  if (status === 401) return 'Session expired or not authenticated. Sign in again.'
  if (status === 403) {
    if (mfa?.mfa_required && !mfa?.mfa_verified) return 'MFA verification required for platform admin.'
    return 'Platform admin access required (or IP allowlist / permission denied).'
  }
  if (status === 404) {
    return `${source}: not found. Check ADMIN_CONSOLE_ENABLED=true, backend restart, platform route/proxy, or entity name.`
  }
  if (status === 429) return 'Rate limit exceeded. Wait and retry.'
  if (status === 503) return 'Database/query temporarily unavailable.'
  return 'Unable to load. Check backend logs, admin flag, MFA, and database connection.'
}

function FeedRow({ item }: { item: LiveEvent }) {
  return (
    <motion.li
      className="platform-feed-item"
      layout
      initial={{ opacity: 0, x: 18, scale: 0.98 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -12, scale: 0.98 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
    >
      <span className="platform-feed-dot" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{item.action ?? 'event'}</span>
          <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{fmtTime(item.ts ?? item.time)}</span>
        </div>
        <div className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
          {(item.entity ? `${item.entity}` : '—')} · tenant {item.tenant_id ?? '—'} · actor {item.admin_id ?? '—'}
        </div>
      </div>
    </motion.li>
  )
}

interface SchemaField {
  name: string
  type: string
  nullability?: boolean
  sensitive?: boolean
  primary_key?: boolean
}

interface SchemaEntity extends EntityItem {
  fields?: SchemaField[]
  indexes?: Array<Record<string, unknown>>
  constraints?: Array<Record<string, unknown>>
}

interface SchemaRelationship {
  source_entity: string
  source_fields: string[]
  target_entity: string
  target_fields: string[]
  name?: string
  kind?: 'foreign_key' | 'inferred' | string
  on_delete?: string | null
  on_update?: string | null
}

function UmlDiagram({
  entities,
  relationships,
  onSelect,
}: {
  entities: SchemaEntity[]
  relationships: SchemaRelationship[]
  onSelect?: (name: string) => void
}) {
  const cardW = 300
  const gapX = 34
  const gapY = 42
  const cols = 3
  const margin = 28
  const headerH = 34
  const fieldH = 17

  const heights = entities.map((e) => headerH + 24 + Math.max(1, e.fields?.length ?? 1) * fieldH + 18)
  const rowCount = Math.ceil(entities.length / cols)
  const rowHeights = Array.from({ length: rowCount }, (_, row) =>
    Math.max(...heights.slice(row * cols, row * cols + cols), 180),
  )
  const rowTops: number[] = []
  let rowTop = margin
  for (const rowHeight of rowHeights) {
    rowTops.push(rowTop)
    rowTop += rowHeight + gapY
  }
  const positions = entities.map((_, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    return {
      x: margin + col * (cardW + gapX),
      y: rowTops[row] ?? margin + row * 220,
      h: heights[i] ?? 180,
    }
  })
  const byName = new Map(entities.map((e, i) => [e.name, positions[i]]))
  const width = margin * 2 + cols * cardW + (cols - 1) * gapX
  const height = Math.max(260, ...positions.map((p) => p.y + p.h + margin))
  const fkSources = new Set(relationships.flatMap((r) => r.source_fields.map((f) => `${r.source_entity}.${f}`)))
  const pkSources = new Set(entities.flatMap((e) => (e.fields ?? []).filter((f) => f.primary_key).map((f) => `${e.name}.${f.name}`)))

  return (
    <motion.div className="platform-uml" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
      <div className="platform-uml-legend">
        <strong>UML relationship map</strong>
        <span><i className="pk" /> PK</span>
        <span><i className="fk" /> FK</span>
        <span><i className="masked" /> sensitive name (masked data)</span>
        <span><i className="inferred" /> inferred</span>
        <span><i className="declared" /> declared FK</span>
      </div>
      <div className="platform-uml-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label="UML database relationships">
          <defs>
            <marker id="uml-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L0,6 L9,3 z" className="uml-arrow-head" />
            </marker>
          </defs>
          {relationships.map((r, i) => {
            const s = byName.get(r.source_entity)
            const t = byName.get(r.target_entity)
            if (!s || !t) return null
            const sx = s.x + cardW
            const sy = s.y + 28
            const tx = t.x
            const ty = t.y + 28
            const d = `M ${sx} ${sy} C ${sx + 52} ${sy}, ${tx - 52} ${ty}, ${tx} ${ty}`
            return (
              <g key={`${r.source_entity}-${r.target_entity}-${i}`} className={`uml-edge ${r.kind === 'inferred' ? 'inferred' : 'declared'}`}>
                <path d={d} markerEnd="url(#uml-arrow)" />
                <title>
                  {`${r.source_entity}.${(r.source_fields || []).join(',')} → ${r.target_entity}.${(r.target_fields || []).join(',')} ${r.name ? `(${r.name})` : ''}`}
                </title>
              </g>
            )
          })}
          {entities.map((e, i) => {
            const p = positions[i]!
            const fields = e.fields ?? []
            return (
              <motion.g
                key={e.name}
                className={`uml-table ${e.tenant_owned ? 'tenant-owned' : 'control-plane'}`}
                onClick={() => onSelect?.(e.name)}
                role="button"
                tabIndex={0}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.02, 0.2) }}
              >
                <rect className="uml-card" x={p.x} y={p.y} width={cardW} height={p.h} rx={12} />
                <rect className="uml-header" x={p.x} y={p.y} width={cardW} height={headerH} rx={12} />
                <rect className="uml-header-flat" x={p.x} y={p.y + headerH - 8} width={cardW} height={8} />
                <text className="uml-title" x={p.x + 12} y={p.y + 22}>{e.name}</text>
                <text className="uml-count" x={p.x + cardW - 12} y={p.y + 22} textAnchor="end">{e.approx_count ?? '—'}</text>
                <line x1={p.x} x2={p.x + cardW} y1={p.y + headerH} y2={p.y + headerH} className="uml-divider" />
                {fields.length === 0 ? (
                  <text className="uml-field type" x={p.x + 12} y={p.y + headerH + 20}>schema unavailable</text>
                ) : fields.map((f, fi) => {
                  const key = `${e.name}.${f.name}`
                  const isPk = f.primary_key || pkSources.has(key) || f.name === '_id' || f.name === 'id'
                  const isFk = fkSources.has(key) || f.name.endsWith('_id')
                  return (
                    <g key={f.name}>
                      <rect
                        x={p.x + 1}
                        y={p.y + headerH + 8 + fi * fieldH}
                        width={cardW - 2}
                        height={fieldH}
                        className={fi % 2 ? 'uml-row-alt' : 'uml-row'}
                      />
                      <text className="uml-mark" x={p.x + 10} y={p.y + headerH + 20 + fi * fieldH}>
                        {isPk ? 'PK' : isFk ? 'FK' : ''}
                      </text>
                      <text className={`uml-field name ${f.sensitive ? 'sensitive' : ''}`} x={p.x + 32} y={p.y + headerH + 20 + fi * fieldH}>
                        {f.name}{f.sensitive ? ' ••••' : ''}
                      </text>
                      <text className="uml-field type" x={p.x + cardW - 10} y={p.y + headerH + 20 + fi * fieldH} textAnchor="end">
                        {`${f.type}${f.nullability === false ? ' not null' : ''}`.slice(0, 34)}
                      </text>
                    </g>
                  )
                })}
                <g className="uml-badges">
                  <text x={p.x + 12} y={p.y + p.h - 7}>
                    {e.tenant_owned ? 'tenant-owned' : 'control-plane'}
                  </text>
                </g>
                <title>{`${e.name}; ${fields.length} fields; ${e.approx_count ?? 'unknown'} approx rows; ${e.tenant_owned ? 'tenant-owned' : 'control-plane'}`}</title>
              </motion.g>
            )
          })}
        </svg>
      </div>
      <div className="platform-uml-connections">
        <h3>Connections</h3>
        {relationships.length === 0 ? <p className="platform-empty">No relationships discovered.</p> : (
          <table className="platform-table">
            <thead><tr><th>From</th><th>Fields</th><th>To</th><th>Target fields</th><th>Type</th><th>Name / actions</th></tr></thead>
            <tbody>
              {relationships.map((r, i) => (
                <tr key={i}>
                  <td>{r.source_entity}</td>
                  <td>{(r.source_fields || []).join(', ')}</td>
                  <td>{r.target_entity}</td>
                  <td>{(r.target_fields || []).join(', ')}</td>
                  <td>{r.kind === 'inferred' ? 'inferred' : 'foreign key'}</td>
                  <td>{[r.name, r.on_delete ? `on delete ${r.on_delete}` : '', r.on_update ? `on update ${r.on_update}` : ''].filter(Boolean).join(' · ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </motion.div>
  )
}

function AnimatedNumber({ value }: { value: number | string }) {
  return (
    <motion.span
      key={String(value)}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="platform-admin-stat-value"
    >
      {value}
    </motion.span>
  )
}

function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="platform-admin-skeleton" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <span key={i} />)}
    </div>
  )
}

function mfaSetupErrorMessage(error: unknown, mfa?: MfaStatusSnapshot): string {
  const status = (error as { response?: { status?: number } })?.response?.status
  if (status === 401) return 'Session expired or not authenticated. Sign in again.'
  if (status === 403) {
    if (mfa?.enrolled && !mfa?.mfa_verified) return 'MFA already enrolled. Verify current session MFA before key rotation, or use recovery/reset.'
    return 'Check base32 key + current 6-digit code; if it remains, check IP allowlist / session / already-enrolled MFA.'
  }
  if (status === 404) return 'Admin console disabled or route not found. Check ADMIN_CONSOLE_ENABLED=true + backend restart.'
  if (status === 429) return 'Rate limit exceeded. Wait and retry.'
  if (status === 500) return 'Server could not verify/store MFA. Check sanitized backend logs (MASTER_KEY, DB, time sync).'
  return 'MFA setup verification failed. Check secret/code + backend availability.'
}

function LiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return <span className="platform-admin-clock"><Clock3 size={13} aria-hidden /> {now.toLocaleTimeString()}</span>
}

/** Streams SSE with Authorization header (native EventSource cannot send it). */
function useAdminSse(url: string, enabled: boolean, onItem: (item: LiveEvent) => void) {
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const base = (import.meta.env.VITE_USER_API_URL ?? '/api/user') as string
    async function run() {
      const token = getActiveToken()
      const res = await fetch(`${base}${url}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: controller.signal,
      })
      if (!res.ok || !res.body) return
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        let idx
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const chunk = buf.slice(0, idx)
          buf = buf.slice(idx + 2)
          for (const line of chunk.split('\n')) {
            if (!line.startsWith('data:')) continue
            const raw = line.slice(5).trim()
            try {
              const payload = JSON.parse(raw)
              if (payload?.type === 'audit' && payload?.item) onItem(payload.item)
              else if (payload?.item) onItem(payload.item)
            } catch { /* ignore keepalive */ }
          }
        }
      }
    }
    run().catch(() => { /* keep UI usable on stream errors */ })
    return () => controller.abort()
  }, [url, enabled, onItem])
}

export default function PlatformAdminConsolePage() {
  const { user } = useAuth()
  const [live, setLive] = useState<LiveEvent[]>([])
  const [entity, setEntity] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [schemaView, setSchemaView] = useState<'tables' | 'uml'>('tables')
  const [mfaCode, setMfaCode] = useState('')
  const [mfaError, setMfaError] = useState<string | null>(null)
  const [mfaBusy, setMfaBusy] = useState(false)
  const [mfaSecret, setMfaSecret] = useState('')
  const [mfaSetupCode, setMfaSetupCode] = useState('')
  const [mfaSetupError, setMfaSetupError] = useState<string | null>(null)
  const [mfaSetupBusy, setMfaSetupBusy] = useState(false)

  const mfaStatusQ = useQuery({
    queryKey: ['platform-admin', 'mfa-status'],
    queryFn: async () => (await authApi.get<{
      enrolled: boolean
      mfa_verified: boolean
      mfa_required: boolean
      recovery_codes_remaining?: number
      recovery_codes_expires_at?: string | null
      recovery_codes_expiring_soon?: boolean
      recovery_codes_expired?: boolean
    }>('/platform-admin/mfa/status')).data,
    retry: false,
  })

  const adminDiagnosticsQ = useQuery({
    queryKey: ['platform-admin', '_diagnostics'],
    queryFn: async () => (await authApi.get<Record<string, unknown>>('/platform-admin/_diagnostics')).data,
    retry: false,
    refetchInterval: 15000,
  })

  const connectionsQ = useQuery({
    queryKey: ['platform-admin', 'connections'],
    queryFn: async () => (await authApi.get<{ items: ConnectionItem[] }>('/platform-admin/connections')).data,
    refetchInterval: 15000, // auto-refresh status pages, never data tables
    retry: false,
  })

  const entitiesQ = useQuery({
    queryKey: ['platform-admin', 'entities'],
    queryFn: async () => (await authApi.get<{ items: EntityItem[] }>('/platform-admin/databases/main/entities')).data,
    retry: false,
  })

  const relationshipsQ = useQuery({
    queryKey: ['platform-admin', 'relationships'],
    queryFn: async () => (await authApi.get<{ entities: SchemaEntity[]; relationships: SchemaRelationship[] }>('/platform-admin/databases/main/relationships')).data,
    retry: false,
  })

  const tenantsQ = useQuery({
    queryKey: ['platform-admin', 'tenants'],
    queryFn: async () => (await authApi.get<{
      items: Array<{
        tenant_id: string
        name?: string
        status?: string
        migration_version?: string
        per_entity_counts_total?: number
        placement?: { primary_engine?: string; secondary_engines?: Array<Record<string, unknown>>; isolation_tier?: string; status?: string }
      }>
      per_entity?: Array<{ entity: string; count: number }>
      tenancy_mode?: string
      db_routing?: string
    }>('/platform-admin/tenants')).data,
    retry: false,
  })

  const syncQ = useQuery({
    queryKey: ['platform-admin', 'sync'],
    queryFn: async () => (await authApi.get<{
      mode?: string
      multi_db?: boolean
      queue_depth?: number
      lag_seconds?: number | null
      failed_events?: Array<{ entity?: string; tenant_id?: string; attempts?: number; status?: string; error_summary?: string | null }>
      shadow_read_mismatches?: Array<{ entity?: string; reason?: string | null }>
      last_shadow_read_mismatches?: Array<{ entity?: string; reason?: string | null }>
      outbox?: { pending?: number; failed?: number; dead_letter?: number; retrying?: number; in_progress?: number }
      note?: string
    }>('/platform-admin/sync')).data,
    retry: false,
  })

  const migrationsQ = useQuery({
    queryKey: ['platform-admin', 'migrations'],
    queryFn: async () => (await authApi.get<{
      per_database?: Array<{ database_id: string; database: string; version: string; source?: string | null; applied_count?: number }>
      per_tenant?: Array<{ tenant_id: string; migration_version: string; status?: string }>
      items?: Array<{ database_id: string; version: string }>
    }>('/platform-admin/migrations')).data,
    retry: false,
  })

  const auditQ = useQuery({
    queryKey: ['platform-admin', 'audit'],
    queryFn: async () => (await authApi.get<{ items: AuditItem[] }>('/platform-admin/audit', { params: { limit: 50 } })).data,
    retry: false,
  })

  const rowsQ = useQuery({
    queryKey: ['platform-admin', 'rows', entity, search],
    queryFn: async () => (await authApi.get<{ items: Array<Record<string, unknown>>; next_cursor?: string | null }>(
      `/platform-admin/databases/main/entities/${encodeURIComponent(entity!)}/rows`,
      { params: { limit: 50 } },
    )).data,
    enabled: !!entity,
    retry: false,
  })

  // NOTE: search on allowed columns is enforced server-side; we send a hint.
  const entities = useMemo(() => entitiesQ.data?.items ?? [], [entitiesQ.data])
  const filteredEntities = useMemo(() => {
    const q = search.trim().toLowerCase()
    return entities.filter((e) => e.name.toLowerCase().includes(q))
  }, [entities, search])

  const sections = [
    { key: 'connections', label: 'Connections', icon: Database, to: '#connections' },
    { key: 'databases', label: 'Databases', icon: ShieldCheck, to: '#databases' },
    { key: 'tenants', label: 'Tenants', icon: Users, to: '#tenants' },
    { key: 'sync', label: 'Sync', icon: RefreshCw, to: '#sync' },
    { key: 'migrations', label: 'Migrations', icon: Activity, to: '#migrations' },
    { key: 'audit', label: 'Audit', icon: Radio, to: '#audit' },
  ]

  useAdminSse('/platform-admin/events', true, (item) => {
    setLive((prev) => [item, ...prev].slice(0, 100))
  })

  const selectedDb = 'main'
  const selectedTenant = 'all tenants'

  function randomBase32(length = 32): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    const bytes = new Uint8Array(length)
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => alphabet[b % 32]).join('')
  }

  const mfaAccount = user?.auth_id || user?.user_name || 'platform-admin'
  const mfaProvisioningUri = useMemo(() => {
    if (!mfaSecret) return ''
    const account = encodeURIComponent(mfaAccount)
    const issuer = encodeURIComponent('LoveLaundry Platform Admin')
    return `otpauth://totp/${issuer}:${account}?secret=${mfaSecret}&issuer=${issuer}&period=30&digits=6&algorithm=SHA1`
  }, [mfaSecret, mfaAccount])

  async function copyMfaSecret() {
    try {
      await navigator.clipboard.writeText(mfaSecret)
    } catch { /* user can select/copy manually */ }
  }

  async function setupMfa() {
    setMfaSetupBusy(true)
    setMfaSetupError(null)
    try {
      await authApi.post('/platform-admin/mfa/setup', { secret: mfaSecret.trim().toUpperCase(), code: mfaSetupCode })
      setMfaSetupCode('')
      setMfaSetupError(null)
    } catch (e) {
      setMfaSetupError(mfaSetupErrorMessage(e, mfaStatusQ.data))
    } finally {
      setMfaSetupBusy(false)
    }
  }

  async function verifyMfa() {
    setMfaBusy(true)
    setMfaError(null)
    try {
      const r = await authApi.post<{ access_token: string }>('/platform-admin/mfa/verify', { code: mfaCode })
      const token = r.data?.access_token
      if (token && typeof localStorage !== 'undefined') localStorage.setItem('ll_token', token)
      setMfaCode('')
      // Reload queries after MFA session upgrade
      window.location.reload()
    } catch {
      setMfaError('MFA verification failed. Try again.')
    } finally {
      setMfaBusy(false)
    }
  }

  const connectionCount = connectionsQ.data?.items.length ?? 0
  const entityCount = entities.length
  const tenantEntityCount = entities.filter((e) => e.tenant_owned).length
  const auditCount = auditQ.data?.items.length ?? 0

  return (
    <motion.div
      className="platform-page platform-admin-console"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: 'easeOut' }}
    >
      <div role="status" className="platform-admin-banner">
        <ShieldCheck size={14} aria-hidden /> {BANNER}
      </div>

      <section className="platform-admin-mfa" aria-label="MFA verification">
        <strong>MFA (TOTP)</strong>
        <input
          value={mfaCode}
          onChange={(e) => setMfaCode(e.target.value.replace(/\s/g, '').slice(0, 12))}
          placeholder="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="TOTP code"
        />
        <button type="button" onClick={verifyMfa} disabled={mfaBusy || mfaCode.length < 6}>
          {mfaBusy ? 'Verifying…' : 'Verify MFA'}
        </button>
        {mfaError && <span className="platform-error">{mfaError}</span>}
      </section>

      <section className="platform-admin-mfa" aria-label="MFA enrollment">
        <strong>MFA enrollment</strong>
        <span className="text-[11px] text-[var(--text-muted)]">
          {mfaStatusQ.data?.enrolled ? 'Enrolled' : 'Not enrolled'}
          {mfaStatusQ.data?.mfa_verified ? ' · session MFA verified' : ''}
          {mfaStatusQ.data?.mfa_required ? ' · required' : ''}
          {mfaStatusQ.data?.recovery_codes_expired ? ' · recovery expired' : mfaStatusQ.data?.recovery_codes_expiring_soon ? ' · recovery expiring soon' : ''}
        </span>
        <button type="button" onClick={() => setMfaSecret(randomBase32(32))} disabled={mfaSetupBusy}>
          Generate secret
        </button>
        <input
          value={mfaSecret}
          onChange={(e) => setMfaSecret(e.target.value.replace(/\s/g, '').toUpperCase().slice(0, 256))}
          placeholder="Base32 secret"
          aria-label="TOTP base32 secret"
        />
        <button type="button" onClick={copyMfaSecret} disabled={!mfaSecret}>Copy key</button>
        <input
          value={mfaSetupCode}
          onChange={(e) => setMfaSetupCode(e.target.value.replace(/\s/g, '').slice(0, 12))}
          placeholder="Current code"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Current TOTP code"
        />
        <button type="button" onClick={setupMfa} disabled={mfaSetupBusy || !mfaSecret || mfaSetupCode.length < 6}>
          {mfaSetupBusy ? 'Verifying…' : 'Register MFA'}
        </button>
        {mfaSetupError && <span className="platform-error">{mfaSetupError}</span>}
        {mfaStatusQ.error && <span className="platform-error">{describeAdminError(mfaStatusQ.error, mfaStatusQ.data, 'MFA status')}</span>}
      </section>

      {mfaSecret && !mfaStatusQ.data?.enrolled && (
        <motion.section className="platform-admin-mfa-qr" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="platform-admin-qr"><QRCodeSVG value={mfaProvisioningUri} size={168} /></div>
          <ol>
            <li><strong>Scan QR</strong> in Google Authenticator / Microsoft Authenticator / Authy / 1Password; or <strong>Copy key</strong> and add it manually.</li>
            <li>Read the <strong>current 6-digit code</strong> shown in your authenticator app.</li>
            <li>Enter it in <strong>Current code</strong>, then click <strong>Register MFA</strong>.</li>
            <li>Codes rotate every <strong>30 seconds</strong>. If one expires, use the newest code.</li>
          </ol>
        </motion.section>
      )}

      <details className="platform-admin-diagnostics">
        <summary>Connection diagnostics</summary>
        {adminDiagnosticsQ.isLoading ? <span className="platform-empty">Checking…</span>
          : adminDiagnosticsQ.error ? <span className="platform-error">{describeAdminError(adminDiagnosticsQ.error, undefined, 'Diagnostics')}</span>
          : <pre className="platform-json-viewer">{JSON.stringify(adminDiagnosticsQ.data ?? {}, null, 2)}</pre>}
      </details>

      <PageHeader
        eyebrow="Platform admin"
        title="Database & Connections Console"
        subtitle="Inspect all databases, entities, data and connections. Cross-tenant view; secrets masked; all access logged."
        actions={
          <span className="platform-admin-header-chips">
            <Badge tone="info">{selectedDb} · {selectedTenant}</Badge>
            <span className="platform-admin-live-chip"><Sparkles size={12} aria-hidden /> live</span>
            <LiveClock />
          </span>
        }
      />

      <section className="platform-admin-stat-grid" aria-label="Admin summary">
        {[
          { label: 'Connections', value: connectionCount, hint: 'configured databases', icon: Database },
          { label: 'Entities', value: entityCount, hint: `${tenantEntityCount} tenant-owned`, icon: ShieldCheck },
          { label: 'Audit events', value: auditCount, hint: 'recent append-only records', icon: Radio },
          { label: 'Live stream', value: live.length, hint: 'events this session', icon: Activity },
        ].map((stat, i) => {
          const Icon = stat.icon
          return (
            <motion.article
              key={stat.label}
              className="platform-admin-stat-card"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.045, duration: 0.25 }}
              whileHover={{ y: -3 }}
            >
              <span className="platform-admin-stat-icon"><Icon size={16} aria-hidden /></span>
              <span className="platform-admin-stat-meta">
                <span className="platform-admin-stat-label">{stat.label}</span>
                <AnimatedNumber value={stat.value} />
                <span className="platform-admin-stat-hint">{stat.hint}</span>
              </span>
            </motion.article>
          )
        })}
      </section>

      <div className="platform-console-grid">
        <nav className="platform-console-nav" aria-label="Platform admin sections">
          {sections.map((s) => {
            const Icon = s.icon
            return (
              <a key={s.key} href={s.to} className="platform-console-nav-item">
                <Icon size={15} aria-hidden /> {s.label}
              </a>
            )
          })}
        </nav>

        <main className="min-w-0">
          <section id="connections" className="platform-section" aria-labelledby="connections-title">
            <div className="platform-section-head">
              <h2 id="connections-title">Connections</h2>
              <p>Status, latency, pool, engine, masked URL, role, lag. Auto-refresh.</p>
            </div>
            {connectionsQ.isLoading ? <Skeleton rows={4} />
              : connectionsQ.error ? <div className="platform-error">{describeAdminError(connectionsQ.error, mfaStatusQ.data, 'Connections')}</div>
              : (connectionsQ.data?.items.length ?? 0) === 0 ? <div className="platform-empty">No connections.</div>
              : (
                <table className="platform-table">
                  <thead><tr><th>Engine</th><th>Role</th><th>URL (masked)</th><th>Status</th><th>Latency</th></tr></thead>
                  <tbody>
                    {(connectionsQ.data?.items ?? []).map((c, i) => (
                      <tr key={i}>
                        <td>{c.engine ?? c.db_type ?? '—'}</td>
                        <td>{c.role ?? 'primary'}</td>
                        <td className="font-mono text-[11px]">{masked(c.url ?? c.masked_url)}</td>
                        <td><Badge tone={c.status === 'ok' || c.status === 'healthy' ? 'success' : 'warning'}>{c.status ?? 'unknown'}</Badge></td>
                        <td>{c.latency_ms ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </section>

          <section id="databases" className="platform-section" aria-labelledby="databases-title">
            <div className="platform-section-head"><h2 id="databases-title">Databases</h2><p>Entity list, counts, schema + data.</p></div>
            <div className="platform-admin-selected">Database: <strong>{selectedDb}</strong> · Tenant: <strong>{selectedTenant}</strong></div>
            <div className="platform-admin-view-toggle" role="tablist" aria-label="Database view">
              <button type="button" className={schemaView === 'tables' ? 'active' : ''} onClick={() => setSchemaView('tables')}>Tables</button>
              <button type="button" className={schemaView === 'uml' ? 'active' : ''} onClick={() => setSchemaView('uml')}>UML connections</button>
            </div>
            <div className="platform-admin-search">
              <Search size={14} aria-hidden />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter entity name" aria-label="Filter entity name" />
            </div>
            {entitiesQ.isLoading ? <Skeleton rows={5} />
              : entitiesQ.error ? <div className="platform-error">{describeAdminError(entitiesQ.error, mfaStatusQ.data, 'Entities')}</div>
              : schemaView === 'uml' ? (
                relationshipsQ.isLoading ? <Skeleton rows={8} />
                : relationshipsQ.error ? <div className="platform-error">{describeAdminError(relationshipsQ.error, mfaStatusQ.data, 'Relationships')}</div>
                : <UmlDiagram entities={relationshipsQ.data?.entities ?? []} relationships={relationshipsQ.data?.relationships ?? []} onSelect={setEntity} />
              )
              : filteredEntities.length === 0 ? <div className="platform-empty">No entities.</div>
              : (
                <table className="platform-table">
                  <thead><tr><th>Name</th><th>Approx. count</th><th>Type</th></tr></thead>
                  <tbody>
                    {filteredEntities.map((e) => (
                      <tr key={e.name} onClick={() => setEntity(e.name)} className="cursor-pointer hover:bg-[var(--surface-2)]">
                        <td>{e.name}</td>
                        <td>{e.approx_count ?? '—'}</td>
                        <td>{e.control_plane ? 'control-plane' : e.tenant_owned ? 'tenant-owned' : 'system'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

            {entity && (
              <div className="platform-entity-panel">
                <div className="platform-section-head"><h3>{entity}</h3><p>Data (masked values shown as ••••; server-side pagination/sort/filter).</p></div>
                {rowsQ.isLoading ? <div className="platform-empty">Loading…</div>
                  : rowsQ.error ? <div className="platform-error">{describeAdminError(rowsQ.error, mfaStatusQ.data, 'Entity rows')}</div>
                  : (rowsQ.data?.items.length ?? 0) === 0 ? <div className="platform-empty">No rows.</div>
                  : (
                    <pre className="platform-json-viewer">{JSON.stringify(rowsQ.data?.items, null, 2)}</pre>
                  )}
              </div>
            )}
          </section>

          <section id="tenants" className="platform-section" aria-labelledby="tenants-title">
            <div className="platform-section-head"><h2 id="tenants-title">Tenants</h2><p>Registry, placement, status, migration version, per-entity counts. Secrets/URLs hidden.</p></div>
            {tenantsQ.isLoading ? <Skeleton rows={5} />
              : tenantsQ.error ? <div className="platform-error">{describeAdminError(tenantsQ.error, mfaStatusQ.data, 'Tenants')}</div>
              : (tenantsQ.data?.items.length ?? 0) === 0 ? <div className="platform-empty">No tenants registered.</div>
              : (
                <>
                  <div className="platform-admin-selected">Tenancy: <strong>{tenantsQ.data?.tenancy_mode ?? '—'}</strong> · Routing: <strong>{tenantsQ.data?.db_routing ?? '—'}</strong></div>
                  <table className="platform-table">
                    <thead><tr><th>Tenant</th><th>Name</th><th>Status</th><th>Engine</th><th>Isolation</th><th>Placement</th><th>Migration</th><th>Rows</th></tr></thead>
                    <tbody>
                      {(tenantsQ.data?.items ?? []).map((t) => (
                        <tr key={t.tenant_id}>
                          <td className="font-mono text-[11px]">{t.tenant_id}</td>
                          <td>{t.name ?? '—'}</td>
                          <td><Badge tone={t.status === 'ACTIVE' || t.status === 'active' ? 'success' : 'warning'}>{t.status ?? 'unknown'}</Badge></td>
                          <td>{t.placement?.primary_engine ?? '—'}</td>
                          <td>{t.placement?.isolation_tier ?? '—'}</td>
                          <td>{t.placement?.status ?? '—'}</td>
                          <td>{t.migration_version ?? 'not tracked'}</td>
                          <td>{t.per_entity_counts_total ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {(tenantsQ.data?.per_entity?.length ?? 0) > 0 && (
                    <div className="platform-entity-panel">
                      <h3>Per-entity counts</h3>
                      <table className="platform-table"><thead><tr><th>Entity</th><th>Total</th></tr></thead><tbody>
                        {(tenantsQ.data?.per_entity ?? []).map((e) => <tr key={e.entity}><td>{e.entity}</td><td>{e.count}</td></tr>)}
                      </tbody></table>
                    </div>
                  )}
                </>
              )}
          </section>

          <section id="sync" className="platform-section" aria-labelledby="sync-title">
            <div className="platform-section-head"><h2 id="sync-title">Sync</h2><p>Outbox lag, failed events, shadow-read mismatches. Read-only.</p></div>
            {syncQ.isLoading ? <Skeleton rows={5} />
              : syncQ.error ? <div className="platform-error">{describeAdminError(syncQ.error, mfaStatusQ.data, 'Sync')}</div>
              : syncQ.data ? (
                <>
                  <div className="platform-admin-stat-grid">
                    <motion.article className="platform-admin-stat-card"><span className="platform-admin-stat-meta"><span className="platform-admin-stat-label">Queue</span><span className="platform-admin-stat-value">{syncQ.data.queue_depth ?? 0}</span><span className="platform-admin-stat-hint">events</span></span></motion.article>
                    <motion.article className="platform-admin-stat-card"><span className="platform-admin-stat-meta"><span className="platform-admin-stat-label">Pending</span><span className="platform-admin-stat-value">{syncQ.data.outbox?.pending ?? 0}</span><span className="platform-admin-stat-hint">outbox</span></span></motion.article>
                    <motion.article className="platform-admin-stat-card"><span className="platform-admin-stat-meta"><span className="platform-admin-stat-label">Failed</span><span className="platform-admin-stat-value">{(syncQ.data.outbox?.failed ?? 0) + (syncQ.data.outbox?.dead_letter ?? 0)}</span><span className="platform-admin-stat-hint">failed + DLQ</span></span></motion.article>
                    <motion.article className="platform-admin-stat-card"><span className="platform-admin-stat-meta"><span className="platform-admin-stat-label">Lag</span><span className="platform-admin-stat-value">{syncQ.data.lag_seconds == null ? '—' : Math.round(syncQ.data.lag_seconds)}</span><span className="platform-admin-stat-hint">seconds</span></span></motion.article>
                  </div>
                  <p className="platform-empty">Mode {syncQ.data.mode ?? '—'} · {syncQ.data.multi_db ? 'multi-DB' : 'single-DB'} · {syncQ.data.note ?? ''}</p>
                  <h3>Failed events</h3>
                  {(syncQ.data.failed_events?.length ?? 0) === 0 ? <div className="platform-empty">No failed events.</div> : (
                    <table className="platform-table"><thead><tr><th>Entity</th><th>Tenant</th><th>Attempts</th><th>Status</th><th>Error</th></tr></thead><tbody>
                      {(syncQ.data.failed_events ?? []).map((e, i) => <tr key={i}><td>{e.entity ?? '—'}</td><td>{e.tenant_id ?? '—'}</td><td>{e.attempts ?? 0}</td><td>{e.status ?? '—'}</td><td>{e.error_summary ?? '—'}</td></tr>)}
                    </tbody></table>
                  )}
                  <h3>Shadow-read mismatches</h3>
                  {(syncQ.data.shadow_read_mismatches?.length ?? 0) === 0 ? <div className="platform-empty">No shadow-read mismatches.</div> : (
                    <table className="platform-table"><thead><tr><th>Entity</th><th>Reason</th></tr></thead><tbody>
                      {(syncQ.data.shadow_read_mismatches ?? []).map((m, i) => <tr key={i}><td>{m.entity ?? '—'}</td><td>{m.reason ?? '—'}</td></tr>)}
                    </tbody></table>
                  )}
                </>
              ) : <div className="platform-empty">No sync data.</div>}
          </section>

          <section id="migrations" className="platform-section" aria-labelledby="migrations-title">
            <div className="platform-section-head"><h2 id="migrations-title">Migrations</h2><p>Migration version per database + tenant. `not tracked` means no registry.</p></div>
            {migrationsQ.isLoading ? <Skeleton rows={5} />
              : migrationsQ.error ? <div className="platform-error">{describeAdminError(migrationsQ.error, mfaStatusQ.data, 'Migrations')}</div>
              : (
                <>
                  <h3>Per database</h3>
                  {(migrationsQ.data?.per_database?.length ?? 0) === 0 ? <div className="platform-empty">No migration data.</div> : (
                    <table className="platform-table"><thead><tr><th>Database</th><th>Engine</th><th>Version</th><th>Source</th><th>Applied</th></tr></thead><tbody>
                      {(migrationsQ.data?.per_database ?? []).map((m) => <tr key={m.database_id}><td>{m.database_id}</td><td>{m.database}</td><td>{m.version}</td><td>{m.source ?? '—'}</td><td>{m.applied_count ?? '—'}</td></tr>)}
                    </tbody></table>
                  )}
                  <h3>Per tenant</h3>
                  {(migrationsQ.data?.per_tenant?.length ?? 0) === 0 ? <div className="platform-empty">No per-tenant migration data.</div> : (
                    <table className="platform-table"><thead><tr><th>Tenant</th><th>Version</th><th>Status</th></tr></thead><tbody>
                      {(migrationsQ.data?.per_tenant ?? []).map((m) => <tr key={m.tenant_id}><td>{m.tenant_id}</td><td>{m.migration_version}</td><td>{m.status ?? '—'}</td></tr>)}
                    </tbody></table>
                  )}
                </>
              )}
          </section>

          <section id="audit" className="platform-section" aria-labelledby="audit-title">
            <div className="platform-section-head"><h2 id="audit-title">Audit</h2><p>Append-only access log; cannot be edited or deleted.</p></div>
            {auditQ.isLoading ? <Skeleton rows={4} />
              : auditQ.error ? <div className="platform-error">{describeAdminError(auditQ.error, mfaStatusQ.data, 'Audit')}</div>
              : (auditQ.data?.items.length ?? 0) === 0 ? <div className="platform-empty">No audit entries.</div>
              : (
                <table className="platform-table">
                  <thead><tr><th>Time</th><th>Action</th><th>Admin</th><th>Entity</th><th>Tenant</th><th>IP</th></tr></thead>
                  <tbody>
                    {(auditQ.data?.items ?? []).map((a, i) => (
                      <tr key={i}><td>{fmtTime(a.ts ?? a.time)}</td><td>{a.action ?? '—'}</td><td>{a.admin_id ?? '—'}</td><td>{a.entity ?? '—'}</td><td>{a.tenant_id ?? '—'}</td><td>{a.ip ?? '—'}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
          </section>
        </main>

        <aside className="platform-admin-live" aria-label="Live activity">
          <div className="platform-section-head"><h2><Radio size={15} aria-hidden /> Live activity</h2><p>What changed · who · when</p></div>
          {live.length === 0 ? <div className="platform-empty">Waiting for events…</div> : (
            <ul className="platform-feed">
              <AnimatePresence initial={false}>
                {live.map((item, i) => <FeedRow key={item.id ?? `${item.ts ?? i}-${item.action ?? i}`} item={item} />)}
              </AnimatePresence>
            </ul>
          )}
        </aside>
      </div>
    </motion.div>
  )
}
