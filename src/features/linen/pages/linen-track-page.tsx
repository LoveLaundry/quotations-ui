import { useParams } from 'react-router-dom'
import { Breadcrumb } from '../../../components/ui/breadcrumb'
import { EmptyState } from '../../../components/ui/empty-state'
import { ScanLine } from 'lucide-react'

export default function LinenTrackPage() {
  const { code } = useParams<{ code: string }>()
  const trackingCode = code ?? '—'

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
        <Breadcrumb items={[{ label: 'Linen' }, { label: 'Track' }]} />

        <div className="glass-card rounded-xl border border-[var(--border)] px-5 py-4 shadow-[var(--shadow-sm)] sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.06em] text-[var(--text-faint)] uppercase">
                Live item status
              </p>
              <h1 className="mt-1 text-[21px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[24px]">
                Linen tracking
              </h1>
              <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
                Tracking code:{' '}
                <span className="font-mono font-medium text-[var(--text-secondary)]">{trackingCode}</span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-text)]">
              <ScanLine size={13} aria-hidden />
              Scan to update
            </span>
          </div>
        </div>

        <EmptyState
          icon={<ScanLine className="size-[18px]" aria-hidden />}
          title="No scan events yet"
          description="Once this item is scanned at a laundry or hotel, its movement history will appear here."
          className="glass-card rounded-xl border border-[var(--border)] bg-[var(--surface)]"
        />
      </div>
    </main>
  )
}
