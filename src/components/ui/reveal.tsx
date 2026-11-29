import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../lib/utils'

interface RevealProps {
  children: ReactNode
  className?: string
  /** Stagger offset in milliseconds. */
  delay?: number
}

/** Opt-in scroll reveal for bespoke sections that do not use Card/PageHeader. */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  return (
    <div
      className={cn('scroll-reveal min-w-0', className)}
      style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}
    >
      {children}
    </div>
  )
}
