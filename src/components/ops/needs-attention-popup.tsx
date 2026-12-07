import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert as WarningCircle, ChevronRight as CaretRight, ShieldAlert as ShieldWarning } from 'lucide-react'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import { Notice } from '../ui/notice'
import { Skeleton } from '../ui/skeleton'
import { useAdjustments, useReconciliationIssues } from '../../features/today/hooks/useDailyOps'

const SEEN_KEY = 'll-needs-attention-seen'

/**
 * Shows the "Needs attention" items once per browser session after login.
 * Dismissible by the user; does not re-open until a new session.
 */
export function NeedsAttentionPopup() {
  const [open, setOpen] = useState(false)
  const { data: adjustments, isLoading: loadingAdj, isError: errAdj } = useAdjustments('REQUESTED')
  const { data: recon, isLoading: loadingRecon, isError: errRecon } = useReconciliationIssues()

  const pendingAdj = adjustments ?? []
  const issues = recon?.items ?? []
  const loading = (loadingAdj && !errAdj) || (loadingRecon && !errRecon)
  const total = pendingAdj.length + issues.length

  useEffect(() => {
    // Don't block forever on a hanging/failed request.
    if (loading) return
    if (typeof window === 'undefined') return
    if (sessionStorage.getItem(SEEN_KEY) === '1') return
    if (total > 0) setOpen(true)
    else sessionStorage.setItem(SEEN_KEY, '1')
  }, [loading, total])

  const dismiss = () => {
    try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* ignore */ }
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) dismiss() }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldWarning size={16} aria-hidden className="text-[var(--text-faint)]" />
            Needs attention
          </DialogTitle>
          <DialogDescription>
            Items that need your attention before continuing.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : total === 0 ? (
            <Notice tone="success" title="All clear">No pending adjustments and no reconciliation issues.</Notice>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Badge tone="danger" size="xs" dot>{total} open</Badge>
              </div>

              {pendingAdj.length > 0 && (
                <div>
                  <p className="section-label">Quantity adjustments awaiting approval</p>
                  <div className="divide-y divide-[var(--border)] overflow-hidden rounded border border-[var(--border)]">
                    {pendingAdj.slice(0, 6).map((a) => (
                      <div key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {a.item_name}
                            {a.specification && <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">{a.specification}</span>}
                          </p>
                          <p className="truncate text-[12px] text-[var(--text-muted)]">
                            <span className="tabular-nums">{a.original_qty} → {a.corrected_qty}</span>
                            {a.reason && ` · ${a.reason}`}
                            {a.requested_by && ` · by ${a.requested_by}`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {issues.length > 0 && (
                <div>
                  <p className="section-label">Reconciliation issues</p>
                  <ul className="divide-y divide-[var(--border)] overflow-hidden rounded border border-[var(--border)]">
                    {issues.slice(0, 6).map((row) => (
                      <li key={row.id}>
                        <Link
                          to={`/gate-passes/${row.id}`}
                          className="flex items-center gap-3 px-3 py-2.5 transition-colors duration-100 hover:bg-[var(--surface-hover)]"
                          onClick={dismiss}
                        >
                          <WarningCircle size={15} aria-hidden className="shrink-0 text-[var(--warning-text)]" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">#{row.gate_pass_number} · {row.client_name}</p>
                            <p className="truncate text-[12px] text-[var(--text-muted)]">
                              {row.issues.map((i) => i.code).join(', ')}
                              {row.legacy_marked && ' · legacy marked'}
                            </p>
                          </div>
                          <CaretRight size={14} aria-hidden className="shrink-0 text-[var(--text-faint)]" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={dismiss}>Close</Button>
          <Button asChild onClick={dismiss}>
            <Link to="/today">Open Today</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
