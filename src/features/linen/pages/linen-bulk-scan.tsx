import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../../../context/AuthContext'
import { canPerformScanAction, filterAllowedScanActions, getScanSide } from '../../../lib/scan-access'
import { useBulkScan } from '../hooks/useLinen'
import { LinenTagCompact } from '../components/linen-tag'
import { SCAN_ACTIONS } from '../../../types/linen'
import { Card, CardContent } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { Breadcrumb } from '../../../components/ui/breadcrumb'
import { Zap, CheckCircle, AlertTriangle, Trash2, X, Loader2, ArrowRight } from 'lucide-react'

export default function LinenBulkScan() {
  const { user, support } = useAuth()
  const scanSide = getScanSide(user, support)
  const allowedActions = useMemo(
    () => filterAllowedScanActions(SCAN_ACTIONS, user, support),
    [user, support],
  )
  const [codes, setCodes] = useState<string[]>([])
  const [input, setInput] = useState('')
  const [action, setAction] = useState('')
  const [location, setLocation] = useState('')
  const [skipped, setSkipped] = useState(0)
  const [sessionTotal, setSessionTotal] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const bulkMutation = useBulkScan()
  const selectedAction = allowedActions.find(a => a.value === action)

  useEffect(() => {
    if (!allowedActions.length) {
      if (action) setAction('')
      return
    }
    if (!allowedActions.some((a) => a.value === action)) {
      setAction(allowedActions[0].value)
    }
  }, [action, allowedActions])

  const addCode = () => {
    const raw = input.trim().toUpperCase()
    if (!raw) return
    const parts = raw.split(/[\n\s]+/).filter(Boolean)
    const fresh = parts.filter(c => !codes.includes(c))
    setCodes(prev => [...prev, ...fresh])
    setSkipped(parts.length - fresh.length)
    setInput('')
    inputRef.current?.focus()
  }

  const removeCode = (code: string) => setCodes(prev => prev.filter(c => c !== code))
  const clearAll = () => { setCodes([]); setInput(''); setSkipped(0) }

  const handleBulkScan = () => {
    if (!codes.length) return
    if (!canPerformScanAction(user, action, support)) {
      toast.error('You are not allowed to perform this scan action')
      return
    }
    setSessionTotal(codes.length)
    bulkMutation.mutate(
      { codes, action, location: location || undefined },
      { onSuccess: () => { setCodes([]); setSkipped(0) } }
    )
  }

  return (
    <div className="space-y-5">
      <Breadcrumb items={[{ label: 'Linen' }, { label: 'Bulk Scan' }]} />

      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: '"Spectral", Georgia, serif' }}>
          Bulk Scan
        </h1>
        <p className="text-sm text-[var(--text-muted)]">Process multiple linens with a single action</p>
      </div>

      {!allowedActions.length && (
        <Card className="border border-[var(--border)] shadow-sm">
          <CardContent className="p-4 text-sm text-[var(--text-muted)]">
            {scanSide === 'unknown'
              ? 'Bulk scanning is unavailable for this session.'
              : 'No bulk scan actions are available for this role.'}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col lg:flex-row gap-5">
        {/* Left — input */}
        <div className="flex-1 space-y-4">
          <Card className="border border-[var(--border)] shadow-sm">
            <CardContent className="p-5 space-y-4">
              <div>
                <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Action</label>
                <div className="flex gap-3 items-center">
                  <select
                    value={action}
                    onChange={e => setAction(e.target.value)}
                    className="flex-1 min-h-10 px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors"
                  >
                    {allowedActions.map(sa => <option key={sa.value} value={sa.value}>{sa.label}</option>)}
                  </select>
                  {selectedAction && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap"
                      style={{ color: selectedAction.color, backgroundColor: selectedAction.color + '14' }}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: selectedAction.color }} />
                      {selectedAction.label}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Location (optional)</label>
                <input
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="e.g. Hotel Floor 3, Room 301"
                  className="w-full min-h-10 px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">
                  Linen IDs ({codes.length} added)
                </label>
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addCode() }
                  }}
                  placeholder={"Enter linen IDs, one per line or space-separated...\ne.g. BSG-A0001XL BSG-A0002XT"}
                  rows={4}
                  className="w-full min-h-10 px-3 py-2 text-sm font-mono border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] resize-none focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors"
                />
                <div className="flex items-center gap-2 mt-2">
                  <Button variant="outline" size="sm" onClick={addCode} disabled={!input.trim()}>Add</Button>
                  <Button variant="outline" size="sm" onClick={clearAll} disabled={!codes.length}><Trash2 size={12} className="mr-1" />Clear All</Button>
                  {skipped > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-red-600">
                      <AlertTriangle size={12} /> {skipped} duplicate(s) skipped
                    </span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Button
            onClick={handleBulkScan}
            disabled={codes.length === 0 || !action || bulkMutation.isPending}
            className="w-full h-11"
            size="lg"
          >
            {bulkMutation.isPending ? <Loader2 size={16} className="animate-spin mr-2" /> : <Zap size={16} className="mr-2" />}
            {bulkMutation.isPending ? `Processing ${sessionTotal} Items...` : `Process ${codes.length} Items`}
          </Button>
        </div>

        {/* Right — queue + results */}
        <div className="lg:w-80 space-y-4">
          {/* Queued codes */}
          <Card className="border border-[var(--border)] shadow-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">Queued ({codes.length})</p>
                {selectedAction && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: selectedAction.color }}>{selectedAction.label}</span>
                )}
              </div>
              {codes.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No codes queued yet</p>
              ) : (
                <p className="text-xs text-[var(--text-muted)] mb-2">Press Enter while typing to add codes quickly</p>
              )}
              {codes.length > 0 && (
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {codes.map((code) => (
                    <div key={code} className="flex items-center justify-between text-xs font-mono py-1.5 px-2 rounded bg-[var(--surface)] border border-[var(--border)]">
                      <span className="text-[var(--text-primary)]">{code}</span>
                      <button onClick={() => removeCode(code)} className="text-[var(--text-muted)] hover:text-red-500 transition-colors"><X size={12} /></button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results */}
          {bulkMutation.data && (
            <Card className="border border-[var(--border)] shadow-sm">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">Last Result</p>
                  <span className="text-[10px] text-[var(--text-muted)]">{sessionTotal} submitted</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                    <CheckCircle size={12} /> {bulkMutation.data.total_processed} processed
                  </span>
                  {bulkMutation.data.total_errors > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                      <AlertTriangle size={12} /> {bulkMutation.data.total_errors} errors
                    </span>
                  )}
                </div>
                {bulkMutation.data.processed?.length > 0 && (
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    <p className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">Processed</p>
                    {bulkMutation.data.processed.map((p: any) => (
                      <div key={p.linen_id} className="flex min-w-0 flex-wrap items-center gap-2 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs font-mono">
                        <CheckCircle size={13} className="flex-shrink-0 text-green-600" />
                        <LinenTagCompact code={p.linen_id} />
                        <span className="ml-auto text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                          {p.from_status}<ArrowRight size={10} />{p.to_status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {bulkMutation.data.errors?.length > 0 && (
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    <p className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">Errors</p>
                    {bulkMutation.data.errors.map((e: any) => (
                      <div key={e.linen_id} className="flex items-start gap-2 text-xs font-mono py-1.5 px-2 rounded bg-red-50 border border-red-100">
                        <AlertTriangle size={13} className="text-red-600 flex-shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-1">
                          <LinenTagCompact code={e.linen_id} />
                          <p className="break-words text-[10px] text-red-600">{e.error}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}