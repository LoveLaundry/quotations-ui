import { useEffect, useRef, useState } from 'react'
import { cn } from '../../lib/utils'

export interface AnimatedNumberProps {
  value: number
  /** Animation length in milliseconds. */
  duration?: number
  /** Fixed decimal places; inferred from the target value when omitted. */
  decimals?: number
  prefix?: string
  suffix?: string
  className?: string
}

const format = (value: number, decimals: number) =>
  new Intl.NumberFormat('en-LK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)

/**
 * AnimatedNumber — a restrained count-up for summary figures.
 *
 * The animated text is hidden from assistive tech; the final value is exposed
 * once in an sr-only span so a screen reader never announces intermediate
 * numbers. Reduced motion (system or in-app) skips straight to the final value.
 */
export function AnimatedNumber({
  value,
  duration = 550,
  decimals,
  prefix = '',
  suffix = '',
  className,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(0)
  const previous = useRef(0)
  const frame = useRef<number | null>(null)

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.reduceMotion === 'true')

    const from = previous.current
    const to = Number.isFinite(value) ? value : 0
    previous.current = to

    if (reduce || from === to || typeof window === 'undefined') {
      setDisplay(to)
      return
    }

    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(from + (to - from) * eased)
      if (progress < 1) frame.current = requestAnimationFrame(tick)
      else frame.current = null
    }
    frame.current = requestAnimationFrame(tick)

    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
      frame.current = null
    }
  }, [value, duration])

  const places = decimals ?? (Number.isInteger(value) ? 0 : 2)
  const animated = `${prefix}${format(display, places)}${suffix}`
  const finalValue = `${prefix}${format(Number.isFinite(value) ? value : 0, places)}${suffix}`

  return (
    <span className={cn('tabular-nums', className)}>
      <span aria-hidden>{animated}</span>
      <span className="sr-only">{finalValue}</span>
    </span>
  )
}
