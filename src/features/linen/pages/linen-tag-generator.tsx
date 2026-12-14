import { useState, useEffect, useCallback, useRef, type CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import JsBarcode from 'jsbarcode'
import { useGenerateTags } from '../hooks/useLinen'
import { isQueuedTagResponse, linenService } from '../services/linen.service'
import { listAll as listOutbox, subscribeOutbox } from '../../../cache/outbox'
import { useTagPrintOptions } from '../hooks/useTagPrintOptions'
import { checkLetters } from '../lib/linen-code'
import {
 buildTagPrintHtml,
 openTagPrintWindow,
 qrSvgString,
 barcodeSvgString,
 resolveTagPrintOptions,
 type PrintableTag,
 type TagPrintOptions,
} from '../lib/tag-print'
import { entityId, type RegistryEntity } from '../../platform/services/entity-registry.service'
import { listAllHotels } from '../lib/hotel-registry'
import { LINEN_CATEGORIES } from '../../../types/linen'
import { Card, CardContent } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { PageHeader } from '../../../components/ui/page-header'
import { TagPrintDialog } from '../components/tag-print-dialog'
import { Printer, Plus, CheckCircle } from 'lucide-react'
import { formatDayMonthYear, todayISO } from '../../../lib/time'

function linenTrackUrl(linenId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/linen/track/${encodeURIComponent(linenId)}`
}

interface TagItem {
 linen_id: string
 category: string
 item_type: string
 client_name: string
}

interface PendingBatch {
 hotelName: string
 /** Item + hotel code prefix shared by every tag in the batch. */
 codePrefix: string
 quantity: number
 outboxId: number
}

function tagItemsFromLinens(items: TagItem[]): TagItem[] {
 return items.map(i => ({
  linen_id: i.linen_id,
  category: i.category,
  item_type: i.item_type,
  client_name: i.client_name,
 }))
}

/** Mirrors `item_code()` in bill-service so the preview matches printed tags. */
const ITEM_CODE_BY_CATEGORY: Record<string, string> = {
 BEDSHEET: 'BS', PILLOWCASE: 'PC', TOWEL: 'TW', DUVET_COVER: 'DC',
 BATH_MAT: 'BM', UNIFORM: 'UN', TABLECLOTH: 'TC', NAPKIN: 'NK',
 ROBE: 'RB', SLIPPER: 'SL', OTHER: 'OT',
}

/** Mirrors `structured_linen_id()` in bill-service: series letter + four
 * digits + two check letters. The preview must match the printed tag exactly. */
function previewTag(category: string, hotelCode: string, startNumber: number): string {
 const sequence = Math.max(1, Math.min(259974, Math.floor(startNumber) || 1))
 const offset = sequence - 1
 const series = String.fromCharCode(65 + Math.floor(offset / 9999))
 const number = String((offset % 9999) + 1).padStart(4, '0')
 const base = `${ITEM_CODE_BY_CATEGORY[category] || 'OT'}${(hotelCode || 'G').toUpperCase()}-${series}${number}`
 return base + checkLetters(base)
}

function TagBarcode({ value, height = 30 }: { value: string; height?: number }) {
  const ref = useRef<SVGSVGElement>(null)

  useEffect(() => {
  const svg = ref.current
  if (!svg) return
  while (svg.firstChild) svg.removeChild(svg.firstChild)
  svg.style.display = ''
  try {
  JsBarcode(svg, value, { format: 'CODE128', width: 1.5, height, displayValue: false, margin: 0 })
  } catch {
  while (svg.firstChild) svg.removeChild(svg.firstChild)
  svg.style.display = 'none'
  }
  }, [value, height])

  return <svg ref={ref} style={{ width: '80%', height }} />
}

function TagCard({ tag, options }: { tag: TagItem; options: TagPrintOptions }) {
  const r = resolveTagPrintOptions(options)
  const bottomPadding = r.tagPaddingMm + r.attachGapMm
  const style: CSSProperties = {
    width: `${r.tagWidthMm}mm`,
    height: `${r.tagHeightMm}mm`,
    padding: `${r.tagPaddingMm}mm ${r.tagPaddingMm}mm ${bottomPadding}mm`,
    marginRight: `${r.tagMarginRightMm}mm`,
    marginBottom: `${r.tagMarginBottomMm}mm`,
    border: r.border,
    borderRadius: `${r.borderRadiusMm}mm`,
    boxSizing: 'border-box',
    background: '#FFF',
    display: 'flex',
    flexDirection: 'column',
    breakInside: 'avoid',
    pageBreakInside: 'avoid',
  }
  const showQr = r.middle === 'qr'
  const showBarcode = r.middle === 'barcode' || (r.middle === 'qr' && r.showBarcode)

  if (r.template === 'love') {
    const qr = r.middle === 'qr'
    const barcode = r.middle === 'barcode' || (qr && r.showBarcode)
    return (
      <div className="bg-white" style={style}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1mm', height: '100%' }}>
          {r.ornaments && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2mm' }}>
              <div style={{ width: '9mm', height: '9mm', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg viewBox="0 0 40 24" width="9mm" height="9mm" aria-hidden="true" style={{ width: '9mm', height: '9mm' }}>
                  <path d="M20 11 C 13 13, 8 8, 10 2" fill="none" stroke="#000000" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
                  <ellipse cx="11.6" cy="5.2" rx="2.4" ry="1.15" fill="#000000" transform="rotate(-38 11.6 5.2)" />
                </svg>
              </div>
              <div style={{ width: '7mm', height: '7mm', border: '1.5px solid #000', borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg viewBox="0 0 24 20" width="4.2mm" height="4.2mm" aria-hidden="true" style={{ width: '4.2mm', height: '4.2mm' }}>
                  <path d="M12 18 C 7.5 13, 4 9.5, 4 6 C 4 3.2, 6.4 1.6, 9 1.6 C 10.5 1.6, 11.8 2.3, 12 3.5 C 12.2 2.3, 13.5 1.6, 15 1.6 C 17.6 1.6, 20 3.2, 20 6 C 20 9.5, 16.5 13, 12 18 Z" fill="#FF0000" />
                  <path d="M12 16.4 C 8.4 14, 5.6 10.6, 6.6 7 C 7.6 3.6, 12.4 3.6, 13.4 7 C 14.4 10.6, 11.6 14, 12 16.4 Z" fill="none" stroke="#FF0000" strokeWidth={0.9} />
                  <text x="12" y="9.8" textAnchor="middle" dominantBaseline="central" fontFamily="'Courier New', monospace" fontWeight={700} fontSize={6} fill="#FFFFFF">L</text>
                </svg>
              </div>
              <div style={{ width: '9mm', height: '9mm', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg viewBox="0 0 40 24" width="9mm" height="9mm" aria-hidden="true" style={{ width: '9mm', height: '9mm' }}>
                  <path d="M20 11 C 27 13, 32 8, 30 2" fill="none" stroke="#000000" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
                  <ellipse cx="18.4" cy="5.2" rx="2.4" ry="1.15" fill="#000000" transform="rotate(38 18.4 5.2)" />
                </svg>
              </div>
            </div>
          )}
          {qr && <QRCodeSVG value={linenTrackUrl(tag.linen_id)} size={r.qrSize} level="H" includeMargin />}
          {barcode && <TagBarcode value={tag.linen_id} height={r.middle === 'barcode' ? r.qrSize : 22} />}
          {r.showId && <p style={{ fontFamily: "'Courier New', monospace", fontWeight: 700, fontSize: '8px', letterSpacing: '1px', textTransform: 'uppercase' }}>{tag.linen_id}</p>}
          {r.showHotelName && tag.client_name && (
            <p style={{ fontSize: '7px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', textAlign: 'center', fontFamily: 'Georgia, "Times New Roman", serif' }}>{tag.client_name}</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="border-2 bg-white p-3 flex flex-col items-center gap-1" style={style}>
      <p className="text-[8px] font-bold uppercase tracking-widest">Love Laundry</p>
      {showQr && <QRCodeSVG value={linenTrackUrl(tag.linen_id)} size={r.qrSize} level="H" />}
      {showBarcode && <TagBarcode value={tag.linen_id} height={r.middle === 'barcode' ? r.qrSize : 22} />}
      {r.showId && <p className="text-[9px] font-bold font-mono tracking-wider">{tag.linen_id}</p>}
      {r.showHotelName && tag.client_name && <p className="text-[8px] text-[var(--text-muted)]">{tag.client_name}</p>}
    </div>
  )
}

export default function LinenTagGenerator() {
 const [category, setCategory] = useState('BEDSHEET')
 const [itemType, setItemType] = useState('')
 const [size, setSize] = useState('')
 const [color, setColor] = useState('')
 const [department, setDepartment] = useState('')
 const [hotels, setHotels] = useState<RegistryEntity[]>([])
 const [loadingHotels, setLoadingHotels] = useState(true)
 const [hotelsError, setHotelsError] = useState('')
 const [selectedHotelId, setSelectedHotelId] = useState('')
 const [quantity, setQuantity] = useState(10)
 const [startNumber, setStartNumber] = useState(1)
 const [generatedTags, setGeneratedTags] = useState<TagItem[]>([])
 // A queued generate-tags write has no server response to preview. Keep the
 // batch description so the preview can reconcile from the server once the
 // outbox row syncs instead of staying empty forever.
 const [pendingBatch, setPendingBatch] = useState<PendingBatch | null>(null)
 const generateMutation = useGenerateTags()

 const [printOpen, setPrintOpen] = useState(false)
 const { options: printOptions, setOptions: setPrintOptions, resolved: resolvedPrintOptions } = useTagPrintOptions()

 const handleGenerate = () => {
 if (!itemType || !selectedHotel || !hotelCode || hotelCodeError || quantity <= 0) return
 generateMutation.mutate(
 {
 category,
 item_type: itemType,
 client_name: selectedHotel.name,
 quantity,
 start_number: startNumber,
 hotel_id: entityId(selectedHotel),
 hotel_code: hotelCode,
 size: size || undefined,
 color: color || undefined,
 department: department || undefined,
 },
 {
 onSuccess: (data) => {
 if (isQueuedTagResponse(data)) {
 setPendingBatch({
  hotelName: selectedHotel.name,
  codePrefix: `${ITEM_CODE_BY_CATEGORY[category] || 'OT'}${hotelCode}-`,
  quantity,
  outboxId: data.outbox_id,
 })
 return
 }
 setPendingBatch(null)
 setGeneratedTags(tagItemsFromLinens(data.items))
 },
 },
 )
 }

 const handlePrint = useCallback(() => {
 if (!generatedTags.length) return
 const resolved = resolvedPrintOptions
 const printable: PrintableTag[] = generatedTags.map(tag => ({
 linen_id: tag.linen_id,
 qrSvg: qrSvgString(linenTrackUrl(tag.linen_id), resolved.qrSize),
 barcodeSvg: barcodeSvgString(tag.linen_id, 30),
 hotel_name: tag.client_name,
 logoText: (tag.client_name.trim().charAt(0) || 'L').toUpperCase(),
 }))
 const html = buildTagPrintHtml(
 printable,
 `Printed ${formatDayMonthYear(todayISO())}`,
 `${generatedTags[0]?.client_name || 'Love Laundry'} — Linen Tags`,
 printOptions,
 )
 openTagPrintWindow(html)
 }, [generatedTags, printOptions, resolvedPrintOptions])

 useEffect(() => {
 let active = true
 setLoadingHotels(true)
 setHotelsError('')
 listAllHotels()
 .then(data => {
 if (!active) return
 setHotels(data)
 setLoadingHotels(false)
 })
 .catch(() => {
 if (!active) return
 setHotels([])
 setHotelsError('Could not load hotels. Check the hotels list and try again.')
 setLoadingHotels(false)
 })
 return () => { active = false }
 }, [])

 // While a batch is queued, wait for its outbox row to sync and then load
 // the created tags from the server. The response may also have been lost
 // after the server already created them, so this runs on every outbox change.
 useEffect(() => {
 if (!pendingBatch) return
 let active = true
 const check = async () => {
 if (!active) return
 const rows = await listOutbox().catch(() => [])
 if (!active || rows.some(row => row.id === pendingBatch.outboxId)) return
 try {
 const page = await linenService.listLinens({
  client_name: pendingBatch.hotelName,
  sort_by: 'created_at',
  sort_order: 'desc',
  limit: 500,
 })
 if (!active) return
 const matching = page.items
  .filter(item => item.linen_id.startsWith(pendingBatch.codePrefix))
  .slice(0, pendingBatch.quantity)
 if (matching.length) setGeneratedTags(tagItemsFromLinens(matching))
 setPendingBatch(null)
 } catch {
 // Keep the notice; the next outbox change retries.
 }
 }
 void check()
 const unsubscribe = subscribeOutbox(() => void check())
 return () => {
 active = false
 unsubscribe()
 }
 }, [pendingBatch])

 const selectedHotel = hotels.find(hotel => entityId(hotel) === selectedHotelId)
 const hotelCode = selectedHotel?.hotel_code?.trim().toUpperCase() || ''
 // The tag prefix is item letters + hotel code (1-5) + series + sequence +
 // checksum, so a missing or longer code can never be printed.
 const hotelCodeError = selectedHotel && !/^[A-Z0-9]{1,5}$/.test(hotelCode)
 ? hotelCode
 ? `This hotel's code "${hotelCode}" is too long for a tag. Set a 1-5 character code in the hotel registry.`
 : 'This hotel has no code yet. Set a 1-5 character code in the hotel registry before generating tags.'
 : ''

 return (
 <div className="space-y-5">
 <PageHeader
 title="Generate Linen Tags"
 subtitle="Create linen IDs and preview printable tags"
 breadcrumb={[{ label: 'Linen' }, { label: 'Tag Generator' }]}
 actions={
 <Button onClick={() => setPrintOpen(true)}>
 <Printer size={16} className="mr-2" />
 Print all {generatedTags.length} tags
 </Button>
 }
 />

 <div className="flex flex-col lg:flex-row gap-5">
 {/* Form */}
 <Card className="lg:w-96 border border-[var(--border)] shadow-sm">
 <CardContent className="p-5 space-y-4">
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Category</label>
 <select value={category} onChange={e => setCategory(e.target.value)}
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors">
 {LINEN_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
 </select>
 </div>
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Item Type *</label>
 <input value={itemType} onChange={e => setItemType(e.target.value)} placeholder="e.g. King Bedsheet"
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors" />
 </div>
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Hotel / Owner *</label>
 <select value={selectedHotelId} onChange={e => setSelectedHotelId(e.target.value)}
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors">
 <option value="">{hotels.length ? 'Select a hotel record' : loadingHotels ? 'Loading hotel records...' : hotelsError ? 'Hotels unavailable' : 'No hotels found'}</option>
 {hotels.map(hotel => (
 <option key={entityId(hotel)} value={entityId(hotel)}>
 {hotel.name}{hotel.hotel_code ? ` — ${hotel.hotel_code}` : ' — no code'}
 </option>
 ))}
 </select>
 {hotelsError ? (
 <p className="mt-1 text-[11px] text-[var(--danger)]" role="alert">{hotelsError}</p>
 ) : null}
 {hotelCodeError ? (
 <p className="mt-1 text-[11px] text-[var(--danger)]" role="alert">{hotelCodeError}</p>
 ) : null}
 <p className="mt-1 text-[11px] text-[var(--text-muted)]">
 Hotel code is read from the selected hotels list record. Tags will look like <span className="font-mono font-semibold">{previewTag(category, hotelCode, startNumber)}</span>.
 </p>
 </div>
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Quantity *</label>
 <input type="number" value={quantity} onChange={e => setQuantity(Number(e.target.value))} min={1} max={10000}
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors" />
 </div>
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Start number *</label>
 <input type="number" value={startNumber} onChange={e => setStartNumber(Math.max(1, Number(e.target.value) || 1))} min={1} max={259974}
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors" />
 </div>
 </div>
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Size</label>
 <input value={size} onChange={e => setSize(e.target.value)} placeholder="e.g. King"
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors" />
 </div>
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Color</label>
 <input value={color} onChange={e => setColor(e.target.value)} placeholder="e.g. White"
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors" />
 </div>
 </div>
 <div>
 <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Department</label>
 <input value={department} onChange={e => setDepartment(e.target.value)} placeholder="e.g. Housekeeping"
 className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--danger)]/20 focus:border-[var(--danger)] transition-colors" />
 </div>
 <Button onClick={handleGenerate} disabled={!itemType || !hotelCode || Boolean(hotelCodeError) || quantity <= 0 || generateMutation.isPending} className="w-full">
 <Plus size={16} className="mr-2" />
 {generateMutation.isPending ? 'Generating...' : `Generate ${quantity} Tags`}
 </Button>
 </CardContent>
 </Card>

 {/* Preview */}
 <div className="flex-1">
 {generatedTags.length > 0 ? (
 <div className="space-y-3">
 <div className="flex items-center gap-2">
 <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200 text-xs font-semibold">
 <CheckCircle size={12} /> {generatedTags.length} tags ready to print together
 </span>
 </div>
 <div className="flex flex-wrap gap-2">
 {generatedTags.map(tag => <TagCard key={tag.linen_id} tag={tag} options={printOptions} />)}
 </div>
 </div>
 ) : pendingBatch ? (
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-6 text-center">
 <Printer size={40} className="mx-auto mb-3 text-[var(--text-muted)] opacity-30" />
 <p className="text-sm text-[var(--text-muted)]">
 {pendingBatch.quantity} tag{pendingBatch.quantity === 1 ? '' : 's'} saved on this device, waiting for the server.
 They appear here automatically once synced.
 </p>
 </CardContent>
 </Card>
 ) : (
 <Card className="border border-[var(--border)] shadow-sm">
 <CardContent className="p-12 text-center">
 <Printer size={40} className="mx-auto mb-3 text-[var(--text-muted)] opacity-30" />
 <p className="text-sm text-[var(--text-muted)]">Fill in the form and click Generate to preview tags</p>
 </CardContent>
 </Card>
 )}
 </div>
 </div>

 <TagPrintDialog
 open={printOpen}
 onOpenChange={setPrintOpen}
 options={printOptions}
 onOptionsChange={setPrintOptions}
 count={generatedTags.length}
 onPrint={handlePrint}
 disabled={!generatedTags.length}
 />
 </div>
 )
}
