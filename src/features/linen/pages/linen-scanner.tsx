import { useState, useRef, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { canPerformScanAction, filterAllowedScanActions, getScanSide } from '../../../lib/scan-access'
import { useLinenByCode, useScanLinen } from '../hooks/useLinen'
import { useLinenCamera } from '../hooks/useLinenCamera'
import { LinenTagCompact } from '../components/linen-tag'
import { LINEN_STATUS_CONFIG, SCAN_ACTIONS, type LinenStatus } from '../../../types/linen'
import { Card, CardContent } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { PageHeader } from '../../../components/ui/page-header'
import { Camera, CameraOff, Keyboard, Search, CheckCircle, Loader2, RefreshCw, ScanLine, X, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { parseLinenCode } from '../lib/linen-code'
import { CUSTODY_META, custodyOf, custodyWarning } from '../lib/custody'
import { Badge } from '../../../components/ui/badge'

export default function LinenScanner() {
 const { user, support } = useAuth()
 const scanSide = getScanSide(user, support)
 const allowedActions = useMemo(
 () => filterAllowedScanActions(SCAN_ACTIONS, user, support),
 [user, support],
 )
 const [manualMode, setManualMode] = useState(true)
 const [code, setCode] = useState('')
 const [lastScanned, setLastScanned] = useState<string | null>(null)
 const [lastAction, setLastAction] = useState<{ label: string; color: string } | null>(null)
 const inputRef = useRef<HTMLInputElement>(null)
 const { data: linen, refetch, isFetching } = useLinenByCode(lastScanned ?? undefined)
 const scanMutation = useScanLinen()

 const handleCode = useCallback((raw: string) => {
 const parsed = parseLinenCode(raw)
 if (!parsed) {
 toast.error('Not a valid linen tag — check the code and try again')
 return
 }
 setLastAction(null)
 setLastScanned(parsed)
 setCode(parsed)
 refetch()
 toast.info(`Scanned: ${parsed}`)
 }, [refetch])

 const camera = useLinenCamera({ onCode: handleCode })

 const handleLookup = useCallback(() => {
 handleCode(code)
 setCode('')
 }, [code, handleCode])

 const switchToManual = useCallback(() => {
 camera.stop()
 setManualMode(true)
 setTimeout(() => inputRef.current?.focus(), 100)
 }, [camera])

 const handleQuickAction = (action: string) => {
 if (!linen?.id) return
 if (!canPerformScanAction(user, action, support)) {
 toast.error('You are not allowed to perform this scan action')
 return
 }
 const sa = SCAN_ACTIONS.find(a => a.value === action)
 const label = sa?.label ?? action
 scanMutation.mutate(
 { docId: linen.id, payload: { action } },
 {
 onSuccess: () => {
 setLastAction({ label, color: sa?.color ?? 'var(--danger-text)' })
 toast.success(`${label} — ${linen.linen_id}`)
 setTimeout(() => refetch(), 300)
 },
 onError: (error: Error) => toast.error(error.message || 'Scan action failed'),
 }
 )
 }

 const clearScan = useCallback(() => {
 setLastScanned(null)
 setLastAction(null)
 inputRef.current?.focus()
 }, [])

 const stCfg = linen ? (LINEN_STATUS_CONFIG[linen.status as LinenStatus] ?? { label: linen.status, color: 'var(--text-muted)', bg: 'var(--surface-3)' }) : null
 const custody = linen ? CUSTODY_META[custodyOf(linen.status)] : null
 const cameraVisible = camera.active || camera.starting

 return (
 <div className="space-y-5">
 <PageHeader
 title="Scan Linen"
 subtitle="Point the camera at a tag QR, or type the linen ID"
 breadcrumb={[{ label: 'Linen' }, { label: 'Scanner' }]}
 actions={
 <div className="flex gap-2">
 {!camera.active ? (
 <Button variant="outline" size="sm" onClick={(e) => camera.start(e)} disabled={camera.starting} className="gap-2">
 {camera.starting ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
 {camera.starting ? 'Starting...' : 'Start Camera'}
 </Button>
 ) : (
 <Button variant="default" size="sm" onClick={switchToManual} className="gap-2">
 <CameraOff size={14} /> Stop Camera
 </Button>
 )}
 <Button
 variant={manualMode && !camera.active ? 'default' : 'outline'}
 size="sm"
 onClick={switchToManual}
 className="gap-2"
 >
 <Keyboard size={14} /> Manual Entry
 </Button>
 </div>
 }
 />

 {!allowedActions.length && (
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-4 text-sm text-[var(--text-muted)]">
 {scanSide === 'unknown'
 ? 'Scanning is unavailable for this session.'
 : 'No scan actions are available for this role.'}
 </CardContent>
 </Card>
 )}

 {/* Camera preview — the hook injects the <video> as first child */}
 <div
 ref={camera.containerRef}
 data-linen-camera="scanner"
 className="linen-camera-preview relative bg-black rounded-2xl overflow-hidden border border-[var(--border)] shadow-lg"
 style={{ display: cameraVisible ? 'block' : 'none', aspectRatio: '16 / 9', maxHeight: 420 }}
 >
 {camera.starting && (
 <div className="absolute inset-0 flex items-center justify-center bg-black/70 z-10">
 <div className="text-center text-white">
 <Loader2 size={32} className="animate-spin mx-auto mb-2" />
 <p className="text-sm">Starting camera...</p>
 <p className="text-xs mt-1 opacity-70">Accept the permission prompt on your phone</p>
 </div>
 </div>
 )}
 {camera.active && (
 <>
 {/* Viewfinder corners */}
 <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
 <div className="relative w-60 h-60">
 <span className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-white/90 rounded-tl-lg" />
 <span className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-white/90 rounded-tr-lg" />
 <span className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-white/90 rounded-bl-lg" />
 <span className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-white/90 rounded-br-lg" />
 <span className="absolute inset-x-6 top-1/2 h-0.5 bg-white/70 animate-pulse" />
 </div>
 </div>
 <div className="absolute bottom-0 inset-x-0 p-2.5 text-center text-xs text-white/85 bg-black/50 backdrop-blur-sm z-10 flex items-center justify-center gap-2">
 <ScanLine size={13} /> Point camera at a QR code — scanning is continuous
 </div>
 </>
 )}
 </div>

 {/* Camera error */}
 {camera.error && (
 <Card className="border border-red-200 bg-red-50 shadow-sm">
 <CardContent className="p-4">
 <div className="flex items-start gap-3">
 <CameraOff size={18} className="text-red-600 flex-shrink-0 mt-0.5" />
 <div className="flex-1">
 <p className="text-sm font-medium text-red-800">{camera.error}</p>
 <Button size="sm" variant="outline" className="mt-2 text-red-700 border-red-300" onClick={(e) => camera.start(e)}>
 <RefreshCw size={12} className="mr-1" /> Try Again
 </Button>
 </div>
 </div>
 </CardContent>
 </Card>
 )}

 {/* Manual input */}
 {manualMode && !camera.active && (
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-5">
 <div className="flex gap-3">
 <div className="relative flex-1">
 <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
 <input
 ref={inputRef}
 value={code}
 onChange={e => setCode(e.target.value)}
 onKeyDown={e => e.key === 'Enter' && handleLookup()}
 placeholder="Enter linen ID (e.g. BSG-A0001XL)"
 autoFocus
 className="w-full min-h-10 pl-10 pr-4 py-3 text-base font-mono border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors"
 />
 </div>
 <Button onClick={handleLookup} disabled={!code.trim() || isFetching} className="px-6">
 {isFetching ? <Loader2 size={16} className="animate-spin" /> : 'Lookup'}
 </Button>
 </div>
 <p className="mt-2 text-[11px] text-[var(--text-muted)]">
 Paste a scanned code, a tag deep link, or type the ID — checksum is verified automatically.
 </p>
 </CardContent>
 </Card>
 )}

 {/* Not found */}
 {!linen && lastScanned && !isFetching && (
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-8 text-center">
 <p className="text-sm text-[var(--text-muted)]">No linen found with ID:</p>
 <div className="mt-2 flex justify-center"><LinenTagCompact code={lastScanned} /></div>
 <div className="mt-3 flex flex-wrap gap-2 justify-center">
 <Button variant="outline" size="sm" onClick={clearScan}>
 Clear & Try Again
 </Button>
 <Link to="/linen/tags"><Button variant="outline" size="sm">Generate Tags</Button></Link>
 </div>
 </CardContent>
 </Card>
 )}

 {/* Scan result */}
 {linen && (
 <div className="space-y-4">
 <div className="flex items-center gap-3 p-4 rounded-xl border border-[var(--border)]" style={{ backgroundColor: stCfg?.bg }}>
 <div className="w-3.5 h-3.5 rounded-full flex-shrink-0" style={{ backgroundColor: stCfg?.color }} />
 <div className="flex-1 min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <p className="text-sm font-bold" style={{ color: stCfg?.color }}>{stCfg?.label}</p>
 {custody && <Badge tone={custody.tone} dot>{custody.label}</Badge>}
 {lastAction && (
 <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/70 border" style={{ color: lastAction.color, borderColor: lastAction.color + '40' }}>
 <CheckCircle size={10} /> {lastAction.label} applied
 </span>
 )}
 </div>
 <div className="mt-1 flex flex-wrap items-center gap-2">
 <LinenTagCompact code={linen.linen_id} />
 <p className="min-w-0 break-words text-xs text-[var(--text-muted)]">{linen.item_type} · {linen.client_name}</p>
 </div>
 </div>
 <button
 type="button"
 onClick={clearScan}
 className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/5 transition-colors"
 aria-label="Clear scan result"
 title="Scan next item"
 >
 <X size={16} />
 </button>
 {scanMutation.isPending ? (
 <Loader2 size={18} className="animate-spin text-[var(--text-muted)] flex-shrink-0" />
 ) : lastAction ? (
 <CheckCircle size={18} className="text-green-600 flex-shrink-0" />
 ) : null}
 </div>

 <div className="flex flex-col lg:flex-row gap-4">
 <Card className="flex-1 border border-[var(--border)] shadow-sm">
 <CardContent className="p-5">
 <div className="flex items-center justify-between mb-3">
 <h2 className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">Item Info</h2>
 {isFetching && <Loader2 size={14} className="animate-spin text-[var(--text-muted)]" />}
 </div>
 <div className="grid grid-cols-2 gap-3 text-sm">
 {[
 ['Category', linen.category],
 ['Type', linen.item_type],
 ['Client', linen.client_name],
 ['Size', linen.size || '—'],
 ['Color', linen.color || '—'],
 ['Condition', linen.condition],
 ['Washes', String(linen.wash_count)],
 ['Location', linen.location || '—'],
 ].map(([l, v]) => (
 <div key={l}>
 <p className="text-[10px] text-[var(--text-muted)] uppercase">{l}</p>
 <p className="font-semibold text-[var(--text-primary)]">{v}</p>
 </div>
 ))}
 </div>
 <Link to={`/linen/${linen.id}`} className="inline-block mt-4 text-xs text-[var(--danger-text)] hover:underline font-semibold">
 View Full Profile →
 </Link>
 </CardContent>
 </Card>

 <Card className="lg:w-72 border border-[var(--border)] shadow-sm">
 <CardContent className="p-5">
 <h2 className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-3">Quick Actions</h2>
 <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
 {allowedActions.map(sa => {
 const warning = linen ? custodyWarning(sa.value, linen.status) : null
 return (
 <div key={sa.value} className="min-w-0">
 <Button
 variant="outline"
 size="sm"
 className="w-full justify-start text-xs min-h-10 focus:ring-2 focus:ring-[var(--danger)]/20"
 style={{ borderColor: sa.color + '30', color: sa.color }}
 onClick={() => handleQuickAction(sa.value)}
 disabled={scanMutation.isPending}
 title={warning ?? undefined}
 >
 {scanMutation.isPending ? <Loader2 size={12} className="animate-spin mr-2" /> : null}
 {sa.label}
 </Button>
 {warning && (
 <p className="mt-1 flex items-start gap-1 text-[10px] leading-snug text-[var(--warning-text)]">
 <AlertTriangle size={10} className="mt-0.5 shrink-0" aria-hidden="true" /> {warning}
 </p>
 )}
 </div>
 )
 })}
 </div>
 </CardContent>
 </Card>
 </div>
 </div>
 )}
 </div>
 )
}
