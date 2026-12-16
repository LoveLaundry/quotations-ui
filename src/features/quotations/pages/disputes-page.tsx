import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Clock3, Search, ShieldAlert } from 'lucide-react'
import { PageHeader } from '../../../components/ui/page-header'
import { Badge, type BadgeTone } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { EmptyState } from '../../../components/ui/empty-state'
import { ErrorState } from '../../../components/ui/error-state'
import { Skeleton } from '../../../components/ui/skeleton'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog'
import { formatDate } from '../../../lib/utils'
import { describeApiError } from '../../../lib/api-error'
import { disputeService, type Dispute } from '../services/dispute.service'

const STATUS_TONE: Record<string, BadgeTone> = {
  OPEN: 'warning',
  UNDER_REVIEW: 'info',
  RESOLVED: 'success',
  REJECTED: 'neutral',
}

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'REJECTED', label: 'Rejected' },
]

const RESOLVE_OPTIONS = [
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'REJECTED', label: 'Rejected' },
]

const money = (value: number) =>
  `LKR ${new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}`

function reference(dispute: Dispute): string {
  if (dispute.invoice_no) return `Invoice ${dispute.invoice_no}`
  if (dispute.manual_bill_number) return `Bill ${dispute.manual_bill_number}`
  if (dispute.bill_id) return `Bill ${String(dispute.bill_id).slice(-8)}`
  if (dispute.invoice_id) return `Invoice ${String(dispute.invoice_id).slice(-8)}`
  return '—'
}

function DisputeDialog({
  dispute,
  onClose,
  onDone,
}: {
  dispute: Dispute
  onClose: () => void
  onDone: () => void
}) {
  const [status, setStatus] = useState(dispute.status === 'OPEN' ? 'UNDER_REVIEW' : dispute.status)
  const [note, setNote] = useState(dispute.resolution_note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await disputeService.resolve(dispute.id, {
        status,
        resolution_note: note.trim() || undefined,
      })
      toast.success('Dispute updated')
      onDone()
    } catch (cause) {
      setError(describeApiError(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert size={17} className="text-[var(--warning-text)]" aria-hidden />
            {dispute.reason}
          </DialogTitle>
          <DialogDescription>
            {dispute.client_name ?? 'Hotel'} · {reference(dispute)}
            {dispute.created_at ? ` · raised ${formatDate(dispute.created_at)}` : ''}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-[12.5px] text-[var(--text-secondary)]">
            {dispute.details?.trim() || 'No further details were provided.'}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-muted)]">
            <Badge tone={STATUS_TONE[dispute.status] ?? 'neutral'} dot>
              {dispute.status.replaceAll('_', ' ').toLowerCase()}
            </Badge>
            {dispute.amount != null ? <span>Amount in question: <strong className="text-[var(--text-primary)]">{money(dispute.amount)}</strong></span> : null}
            {dispute.resolution_note ? <span>Last note: {dispute.resolution_note}</span> : null}
          </div>

          <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
            New status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)]"
            >
              {RESOLVE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
            Note to the hotel <span className="text-[var(--text-faint)]">(optional)</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="What was checked, and what happens next?"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-[13px] text-[var(--text-primary)]"
            />
          </label>

          {error ? <p className="text-[12px] text-[var(--danger-text)]" role="alert">{error}</p> : null}
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void submit()} loading={busy}>Save update</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function DisputesPage() {
  const [status, setStatus] = useState('OPEN')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Dispute | null>(null)

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['disputes', status, search],
    queryFn: () =>
      disputeService.list({
        status: status || undefined,
        q: search.trim() || undefined,
        limit: 100,
      }),
  })
  const items = data?.items ?? []

  return (
    <div className="space-y-4 pb-10">
      <PageHeader
        title="Disputes"
        subtitle="Hotel queries about a bill or an invoice, and how they were handled"
        actions={
          <Button variant="secondary" onClick={() => void refetch()}>
            Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={status === filter.value}
            onClick={() => setStatus(filter.value)}
            className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              status === filter.value
                ? 'bg-[var(--brand)] text-white shadow-xs'
                : 'bg-[var(--surface-2)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]'
            }`}
          >
            {filter.label}
          </button>
        ))}
        <label className="relative ml-auto w-full max-w-xs">
          <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the reason…"
            className="h-9 pl-8"
            aria-label="Search disputes"
          />
        </label>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-14" />)}
        </div>
      ) : isError ? (
        <ErrorState
          title="Could not load disputes"
          description={error instanceof Error ? error.message : 'Unexpected error'}
          action={<Button variant="secondary" onClick={() => void refetch()}>Try again</Button>}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert size={18} aria-hidden />}
          title={status ? 'Nothing in this queue' : 'No disputes yet'}
          description="Hotels can flag a bill or an invoice from their portal; the query lands here for review."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] uppercase tracking-wide text-[var(--text-faint)]">
                  <th className="px-4 py-3 font-semibold">Hotel</th>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Raised</th>
                </tr>
              </thead>
              <tbody>
                {items.map((dispute) => (
                  <tr
                    key={dispute.id}
                    onClick={() => setSelected(dispute)}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setSelected(dispute)
                      }
                    }}
                    className="cursor-pointer border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{dispute.client_name ?? '—'}</td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">{reference(dispute)}</td>
                    <td className="max-w-[280px] truncate px-4 py-3 text-[var(--text-secondary)]" title={dispute.reason}>{dispute.reason}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--text-secondary)]">
                      {dispute.amount != null ? money(dispute.amount) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[dispute.status] ?? 'neutral'} dot>
                        {dispute.status.replaceAll('_', ' ').toLowerCase()}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 size={12} aria-hidden /> {dispute.created_at ? formatDate(dispute.created_at) : '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selected ? (
        <DisputeDialog
          dispute={selected}
          onClose={() => setSelected(null)}
          onDone={() => {
            setSelected(null)
            void refetch()
          }}
        />
      ) : null}
    </div>
  )
}
