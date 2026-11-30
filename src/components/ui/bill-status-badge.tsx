import { cn } from '../../lib/utils'
import { Badge, type BadgeTone } from './badge'

const CONFIG: Record<string, { label: string; tone: BadgeTone }> = {
  // Canonical payment semantics (design system):
  // Draft = grey (not yet issued) · Confirmed = blue · Paid = green,
  // Partially paid = amber · Overdue/Owed = red · Cancelled = muted.
  DRAFT: { label: 'Draft', tone: 'neutral' },
  CONFIRMED: { label: 'Confirmed', tone: 'brand' },
  ISSUED: { label: 'Issued', tone: 'brand' },
  PARTIALLY_PAID: { label: 'Partial', tone: 'warning' },
  OVERDUE: { label: 'Overdue', tone: 'danger' },
  PAID: { label: 'Paid', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  // Legacy backend values kept readable.
  PENDING: { label: 'Pending', tone: 'danger' },
}

/**
 * Standardized payment-status indicator so paid / partially-paid / unpaid
 * bills are identifiable at a glance everywhere (list, detail, reports).
 * Colour is always paired with a text label (never colour alone).
 */
export function BillStatusBadge({
  status,
  showDot = true,
  className,
}: {
  status?: string | null
  showDot?: boolean
  className?: string
}) {
  if (!status) return null
  const cfg = CONFIG[status] ?? { label: status, tone: 'neutral' as const }
  const cancelled = status.toUpperCase() === 'CANCELLED'

  return (
    <Badge
      tone={cfg.tone}
      dot={showDot}
      className={cn(
        'gap-1.5 rounded-full px-2.5 text-[11px] font-semibold',
        cancelled && 'border-[var(--border-2)] bg-[var(--surface-2)] text-[var(--text-muted)] line-through decoration-[var(--text-muted)]',
        className,
      )}
      title={cfg.label}
      aria-label={cfg.label}
    >
      {cfg.label}
    </Badge>
  )
}

export const BILL_PAYMENT_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'ISSUED',
  'PARTIALLY_PAID',
  'OVERDUE',
  'PAID',
  'CANCELLED',
  'PENDING',
] as const

export const BILL_STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'PARTIALLY_PAID', label: 'Partial' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'PAID', label: 'Paid' },
  { value: 'CANCELLED', label: 'Cancelled' },
] as const
