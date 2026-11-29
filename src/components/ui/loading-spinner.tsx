import { cn } from '../../lib/utils'

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg'
  label?: string
  className?: string
  /** Drops the default `py-8` when composed inside another status surface. */
  compact?: boolean
  /** Set false when the parent already owns `role="status"`. */
  announce?: boolean
}

const SIZE = { sm: 'size-4 border-2', md: 'size-6 border-2', lg: 'size-8 border-2' } as const

/**
 * LoadingSpinner — reserved for whole-view loads. Inside a region, use a
 * skeleton so the surrounding layout stays put.
 */
export function LoadingSpinner({
  size = 'md', label, className, compact = false, announce = true,
}: LoadingSpinnerProps) {
  return (
    <div
      role={announce ? 'status' : undefined}
      aria-live={announce ? 'polite' : undefined}
      className={cn('flex flex-col items-center justify-center gap-2.5', !compact && 'py-8', className)}
    >
      <span
        aria-hidden
        className={cn(
          'animate-spin rounded-full border-[var(--border-2)] border-t-[var(--brand)] motion-reduce:animate-none',
          SIZE[size],
        )}
      />
      {label && <p className="text-[12.5px] text-[var(--text-muted)]">{label}</p>}
      {!label && announce && <span className="sr-only">Loading</span>}
    </div>
  )
}
