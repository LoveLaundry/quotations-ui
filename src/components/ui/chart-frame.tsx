import type { ReactNode } from 'react'

/**
 * ChartFrame — gives a canvas/SVG chart an accessible name and an optional
 * data summary for screen readers. Recharts renders an SVG with no semantic
 * content, so every chart gets `role="img"` plus a text alternative: the
 * `summary` (a short data description) is also exposed visually-hidden, and
 * `label` names the figure.
 */
export function ChartFrame({
  label,
  summary,
  children,
  className,
}: {
  /** Names the chart, e.g. "Monthly revenue bar chart". */
  label: string
  /** Plain-text data summary for assistive tech, e.g. "January LKR 12,000; February LKR 15,000". */
  summary?: string
  children: ReactNode
  className?: string
}) {
  return (
    <figure
      role="img"
      aria-label={summary ? `${label}. ${summary}` : label}
      className={className}
      style={{ margin: 0 }}
    >
      {summary ? <figcaption className="sr-only">{summary}</figcaption> : null}
      {children}
    </figure>
  )
}
