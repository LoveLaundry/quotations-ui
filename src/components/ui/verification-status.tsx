import { cn } from '../../lib/utils'
import { Badge, type BadgeTone } from './badge'

export type VerificationStatusValue = 'VERIFIED' | 'SYNCING' | 'PENDING' | 'FAILED'

interface VerificationStatusProps {
  status?: VerificationStatusValue | string
  className?: string
  showLabel?: boolean
}

const STATUS_CONFIG: Record<string, { label: string; icon: string; tone: BadgeTone }> = {
  VERIFIED: {
    label: 'Verified',
    icon: '✓',
    tone: 'success',
  },
  SYNCING: {
    label: 'Syncing',
    icon: '⏳',
    tone: 'info',
  },
  PENDING: {
    label: 'Pending',
    icon: '⏳',
    tone: 'warning',
  },
  FAILED: {
    label: 'Sync Failed',
    icon: '⚠',
    tone: 'danger',
  },
}

/** Main/Secondary sync state, built on the same tone scale as every other badge. */
export function VerificationStatus({ status, className, showLabel = true }: VerificationStatusProps) {
  const key = (status || 'PENDING').toUpperCase()
  const config = STATUS_CONFIG[key] ?? STATUS_CONFIG.PENDING

  return (
    <Badge
      tone={config.tone}
      className={cn('gap-1 rounded-full text-[11px] font-medium', className)}
      title={`${config.label} — Main/Secondary sync state`}
      aria-label={config.label}
    >
      <span aria-hidden>{config.icon}</span>
      {showLabel && config.label}
    </Badge>
  )
}
