import { Link, useParams } from 'react-router-dom'
import { Breadcrumb } from '../../../components/ui/breadcrumb'
import { EmptyState } from '../../../components/ui/empty-state'
import { Skeleton } from '../../../components/ui/skeleton'
import { Card, CardContent } from '../../../components/ui/card'
import { Badge } from '../../../components/ui/badge'
import { useLinenByCode, useLinenEvents } from '../hooks/useLinen'
import { LINEN_STATUS_CONFIG } from '../../../types/linen'
import { ScanLine, Package, MapPin, Clock, ArrowRight } from 'lucide-react'
import { formatDate } from '../../../lib/utils'

export default function LinenTrackPage() {
  const { code = '' } = useParams<{ code: string }>()
  const trackingCode = code.trim()
  const { data: linen, isLoading, isError, error } = useLinenByCode(trackingCode || undefined)
  const { data: eventsResp, isLoading: eventsLoading } = useLinenEvents(linen?.id)

  return (
    <main
      id="main-content"
      tabIndex={-1}
      aria-label="Linen tracking"
      className="route-enter relative min-h-dvh overflow-hidden bg-[var(--bg)] px-4 py-6 sm:px-6 sm:py-8"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_100%_at_50%_0%,color-mix(in_srgb,var(--brand)_8%,transparent),transparent_72%)]"
      />
      <div className="motion-stagger relative mx-auto w-full max-w-5xl space-y-5">
        <Breadcrumb items={[{ label: 'Linen', href: '/linen' }, { label: 'Track' }]} />

        <div className="glass-card rounded-xl border border-[var(--border)] px-5 py-4 shadow-[var(--shadow-sm)] sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.06em] text-[var(--text-faint)] uppercase">Live item status</p>
              <h1 className="mt-1 text-[21px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[24px]">Linen tracking</h1>
              <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
                Tracking code: <span className="font-mono font-medium text-[var(--text-secondary)]">{trackingCode || '—'}</span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-text)]">
              <ScanLine size={13} aria-hidden />
              QR / barcode tracked
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
          </div>
        ) : isError || !linen ? (
          <Card className="border border-[var(--border)]">
            <CardContent className="p-6">
              <EmptyState
                bare
                icon={<ScanLine className="size-[18px]" aria-hidden />}
                title="Linen not found"
                description={trackingCode ? `No linen item was found for code "${trackingCode}". Check the code or scan again.` : 'No tracking code was provided.'}
                className="surface-nested rounded-xl border border-[var(--border)]"
              />
              {isError && <p className="mt-3 text-[12px] text-[var(--text-muted)]">{(error as any)?.response?.data?.detail || (error as Error)?.message || ''}</p>}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="border border-[var(--border)] shadow-sm">
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-mono text-[15px] font-bold text-[var(--text-primary)]">{linen.linen_id}</p>
                      <Badge style={{ backgroundColor: `${LINEN_STATUS_CONFIG[linen.status]?.color ?? '#888'}20`, color: LINEN_STATUS_CONFIG[linen.status]?.color ?? '#888' }}>
                        {LINEN_STATUS_CONFIG[linen.status]?.label ?? linen.status}
                      </Badge>
                    </div>
                    <p className="text-[13px] text-[var(--text-secondary)]">{linen.item_type} · {linen.category.replace(/_/g, ' ')}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1"><Package size={13} aria-hidden /> {linen.client_name}</span>
                      {linen.location && <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden /> {linen.location}</span>}
                      <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden /> Wash cycles: {linen.wash_count ?? 0}</span>
                    </div>
                  </div>
                  <Link to={`/linen/${linen.id}`} className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--brand-text)] hover:underline">
                    Open full profile <ArrowRight size={13} aria-hidden />
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[var(--border)] shadow-sm">
              <CardContent className="p-5">
                <h2 className="text-[13px] font-semibold text-[var(--text-primary)] mb-3">Movement history</h2>
                {eventsLoading ? (
                  <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
                ) : !eventsResp?.items?.length ? (
                  <p className="text-[13px] text-[var(--text-muted)]">No scan events yet for this item.</p>
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] overflow-hidden">
                    {eventsResp.items.slice(0, 20).map((ev) => (
                      <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[12px]">
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--text-primary)]">{ev.action?.replace(/_/g, ' ')}</p>
                          <p className="text-[var(--text-muted)]">
                            {[ev.from_status, ev.to_status].filter(Boolean).join(' → ')}
                            {ev.location ? ` · ${ev.location}` : ''}
                            {ev.user ? ` · ${ev.user}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 text-[var(--text-faint)]">{formatDate(ev.timestamp)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </main>
  )
}
