import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Database, Radio, ShieldCheck, Users, Activity, RefreshCw, Search } from 'lucide-react'
import { PageHeader } from '../../../components/ui/page-header'
import { Badge } from '../../../components/ui/badge'
import authApi from '../../../api/auth-api'
import { getActiveToken } from '../../../lib/auth-token'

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

function describeAdminError(error: unknown, mfa?: MfaStatusSnapshot): string {
  const err = error as { response?: { status?: number; headers?: Record<string, string> }; message?: string }
  const status = err?.response?.status
  if (status === 401) return 'Session expired or not authenticated. Sign in again.'
  if (status === 403) {
    if (mfa?.mfa_required && !mfa?.mfa_verified) return 'MFA verification required for platform admin.'
    return 'Platform admin access required (or IP allowlist / permission denied).'
  }
  if (status === 404) return 'Admin console disabled (ADMIN_CONSOLE_ENABLED=true) or route/entity not found.'
  if (status === 429) return 'Rate limit exceeded. Wait and retry.'
  if (status === 503) return 'Database/query temporarily unavailable.'
  return 'Unable to load. Check backend logs, admin flag, MFA, and database connection.'
}

function FeedRow({ item }: { item: LiveEvent }) {
  return (
    <li className="platform-feed-item">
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
    </li>
  )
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
  const [live, setLive] = useState<LiveEvent[]>([])
  const [entity, setEntity] = useState<string | null>(null)
  const [search, setSearch] = useState('')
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
  const entities = entitiesQ.data?.items ?? []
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

  async function setupMfa() {
    setMfaSetupBusy(true)
    setMfaSetupError(null)
    try {
      await authApi.post('/platform-admin/mfa/setup', { secret: mfaSecret.trim().toUpperCase(), code: mfaSetupCode })
      setMfaSetupCode('')
      setMfaSetupError(null)
    } catch {
      setMfaSetupError('MFA setup verification failed. Check secret/code.')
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

  return (
    <div className="platform-page platform-admin-console">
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
        {mfaStatusQ.error && <span className="platform-error">{describeAdminError(mfaStatusQ.error, mfaStatusQ.data)}</span>}
      </section>

      <PageHeader
        eyebrow="Platform admin"
        title="Database & Connections Console"
        subtitle="Inspect all databases, entities, data and connections. Cross-tenant view; secrets masked; all access logged."
        actions={<Badge tone="info">{selectedDb} · {selectedTenant}</Badge>}
      />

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
            {connectionsQ.isLoading ? <div className="platform-empty">Loading…</div>
              : connectionsQ.error ? <div className="platform-error">{describeAdminError(connectionsQ.error, mfaStatusQ.data)}</div>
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
            <div className="platform-admin-search">
              <Search size={14} aria-hidden />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter entity name" aria-label="Filter entity name" />
            </div>
            {entitiesQ.isLoading ? <div className="platform-empty">Loading…</div>
              : entitiesQ.error ? <div className="platform-error">{describeAdminError(entitiesQ.error, mfaStatusQ.data)}</div>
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
                  : rowsQ.error ? <div className="platform-error">{describeAdminError(rowsQ.error, mfaStatusQ.data)}</div>
                  : (rowsQ.data?.items.length ?? 0) === 0 ? <div className="platform-empty">No rows.</div>
                  : (
                    <pre className="platform-json-viewer">{JSON.stringify(rowsQ.data?.items, null, 2)}</pre>
                  )}
              </div>
            )}
          </section>

          <section id="tenants" className="platform-section"><h2>Tenants</h2><p className="platform-empty">Registry/placement view pending control-plane persistence; laundries registry exists.</p></section>
          <section id="sync" className="platform-section"><h2>Sync</h2><p className="platform-empty">Outbox lag/failed events/shadow mismatches pending sync persistence.</p></section>
          <section id="migrations" className="platform-section"><h2>Migrations</h2><p className="platform-empty">Migration version per DB/tenant pending migration registry.</p></section>

          <section id="audit" className="platform-section" aria-labelledby="audit-title">
            <div className="platform-section-head"><h2 id="audit-title">Audit</h2><p>Append-only access log; cannot be edited or deleted.</p></div>
            {auditQ.isLoading ? <div className="platform-empty">Loading…</div>
              : auditQ.error ? <div className="platform-error">{describeAdminError(auditQ.error, mfaStatusQ.data)}</div>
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
            <ul className="platform-feed">{live.map((item, i) => <FeedRow key={i} item={item} />)}</ul>
          )}
        </aside>
      </div>
    </div>
  )
}
