import { forwardRef, useEffect, useRef, type ReactNode } from 'react'
import {
  CircleAlert, CircleCheck, Info, TriangleAlert,
} from 'lucide-react'
import { cn } from '../../lib/utils'

/** Shared tone contract for in-form status messages. */
export type FormMessageTone = 'danger' | 'warning' | 'success' | 'info'

export interface FormMessageProps {
  tone?: FormMessageTone
  /** Short uppercase label, e.g. "ERROR SUMMARY". */
  heading: string
  /** Optional sentence between the heading and the message body. */
  title?: ReactNode
  children: ReactNode
  role?: 'alert' | 'status'
  /** Right-aligned control, e.g. "Dismiss" on a save result. */
  action?: ReactNode
  className?: string
  id?: string
}

const TONE_ICON = {
  danger: CircleAlert,
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
} as const

/**
 * FormMessage — the one container for form-level feedback.
 *
 * All tones share the same radius, hairline border, padding and type rhythm so
 * a form never shows competing message cards. Callers supply the wording; this
 * component owns the visual treatment and the announcement semantics.
 */
export const FormMessage = forwardRef<HTMLDivElement, FormMessageProps>(
  function FormMessage({
    tone = 'danger',
    heading,
    title,
    children,
    role = 'status',
    action,
    className,
    id,
  }, ref) {
    const Icon = TONE_ICON[tone]
    return (
      <div
        ref={ref}
        id={id}
        role={role}
        tabIndex={role === 'alert' ? -1 : undefined}
        aria-live={role === 'alert' ? 'assertive' : 'polite'}
        aria-atomic="true"
        className={cn('form-message', `form-message--${tone}`, className)}
      >
        <div className="form-message__main">
          <div className="form-message__header">
            <Icon className="form-message__icon" size={15} aria-hidden="true" />
            <p className="form-message__heading">{heading}</p>
          </div>
          {title ? <p className="form-message__title">{title}</p> : null}
          <div className="form-message__body">{children}</div>
        </div>
        {action ? <div className="form-message__action">{action}</div> : null}
      </div>
    )
  },
)

export interface FormErrorSummaryProps {
  errors: string[]
  heading?: string
  title?: string
  id?: string
}

/**
 * FormErrorSummary — a single announcement for one or many field errors.
 * The messages stay inside the one shared container; no per-error card.
 */
export function FormErrorSummary({
  errors,
  heading = 'ERROR SUMMARY',
  title,
  id,
}: FormErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (errors.length > 0) ref.current?.focus()
  }, [errors.length])

  if (errors.length === 0) return null

  return (
    <FormMessage
      ref={ref}
      id={id}
      tone="danger"
      role="alert"
      heading={heading}
      title={title ?? `Fix ${errors.length} field${errors.length === 1 ? '' : 's'} before saving:`}
    >
      <ul className="form-message__list">
        {errors.map((error, index) => (
          <li key={`${error}-${index}`} className="form-message__item">
            <span className="form-message__bullet" aria-hidden="true" />
            <span>{error}</span>
          </li>
        ))}
      </ul>
    </FormMessage>
  )
}
