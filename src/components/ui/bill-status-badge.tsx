import { cn } from '../../lib/utils'
import { Badge, type BadgeTone } from './badge'

const CONFIG: Record<string, { label: string; tone: BadgeTone }> = {
  PAID: { label: 'Paid', tone: 'success' },
  PARTIALLY_PAID: { label: 'Partial', tone: 'warning' },
  PENDING: { label: 'Pending', tone: 'danger' },
  ISSUED: { label: 'Issued', tone: 'brand' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
}

/**
 * Standardized payment-status indicator so paid / partially-paid / unpaid
 * bills are identifiable at a glance everywhere (list, detail, reports).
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
  return (
    <Badge
      tone={cfg.tone}
      dot={showDot}
      className={cn('gap-1.5 rounded-full px-2.5 text-[11px] font-semibold', className)}
    >
      {cfg.label}
    </Badge>
  )
}

export const BILL_PAYMENT_STATUSES = ['PAID', 'PARTIALLY_PAID', 'PENDING', 'ISSUED', 'DRAFT', 'CANCELLED'] as const

export const BILL_STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'PAID', label: 'Paid' },
  { value: 'PARTIALLY_PAID', label: 'Partial' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'CANCELLED', label: 'Cancelled' },
] as const
