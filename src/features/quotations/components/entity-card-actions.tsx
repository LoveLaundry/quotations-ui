import { Eye, ArrowUpRight, Pencil, Printer, Trash2 } from 'lucide-react'

interface EntityCardActionsProps {
    onQuickView?: () => void
    onOpen?: () => void
    onEdit?: () => void
    onDelete?: () => void
    onPrint?: () => void
}

const iconBtn =
    'inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-[var(--text-faint)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--brand-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-ring)]'

/**
 * Consistent row-action grammar across gate passes, deliveries and bills:
 *  - Eye     → Quick View (popup, never navigates)
 *  - Arrow ↗ → Open full page
 *  - Pencil  → Edit
 *  - Printer → Print
 *  - Trash   → Delete (with confirmation handled by the caller)
 * Every action is ≥44px tall with a visible text label and an accessible name,
 * so destructive actions are never icon-only and never ambiguous.
 * Only the actions the caller wires up are rendered.
 */
export function EntityCardActions({ onQuickView, onOpen, onEdit, onDelete, onPrint }: EntityCardActionsProps) {
    if (!onQuickView && !onOpen && !onEdit && !onDelete && !onPrint) return null
    return (
        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
            {onQuickView && (
                <button type="button" title="Quick view" aria-label="Quick view" onClick={onQuickView} className={iconBtn}>
                    <Eye size={15} aria-hidden="true" />
                    <span className="text-[10.5px] font-medium leading-none">View</span>
                </button>
            )}
            {onOpen && (
                <button type="button" title="Open full page" aria-label="Open full page" onClick={onOpen} className={iconBtn}>
                    <ArrowUpRight size={15} aria-hidden="true" />
                    <span className="text-[10.5px] font-medium leading-none">Open</span>
                </button>
            )}
            {onEdit && (
                <button type="button" title="Edit" aria-label="Edit" onClick={onEdit} className={iconBtn}>
                    <Pencil size={15} aria-hidden="true" />
                    <span className="text-[10.5px] font-medium leading-none">Edit</span>
                </button>
            )}
            {onPrint && (
                <button type="button" title="Print" aria-label="Print" onClick={onPrint} className={iconBtn}>
                    <Printer size={15} aria-hidden="true" />
                    <span className="text-[10.5px] font-medium leading-none">Print</span>
                </button>
            )}
            {onDelete && (
                <button
                    type="button"
                    title="Delete"
                    aria-label="Delete"
                    onClick={onDelete}
                    className={`${iconBtn} hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]`}
                >
                    <Trash2 size={15} aria-hidden="true" />
                    <span className="text-[10.5px] font-medium leading-none">Delete</span>
                </button>
            )}
        </div>
    )
}
