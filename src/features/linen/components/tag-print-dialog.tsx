import { Button } from '../../../components/ui/button'
import {
  Dialog, DialogContent, DialogHeader, DialogBody, DialogFooter,
  DialogTitle, DialogDescription,
} from '../../../components/ui/dialog'
import { Input, Select } from '../../../components/ui/input'
import { Printer } from 'lucide-react'
import { TAG_PAGE_SIZES, type TagPageSize, type TagPrintMiddle, type TagPrintOptions, type TagPrintTemplate } from '../lib/tag-print'

export interface TagPrintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  options: TagPrintOptions
  onOptionsChange: (options: TagPrintOptions) => void
  /** Tags that will be sent to the printer with the current options. */
  count: number
  onPrint: () => void
  disabled?: boolean
}

/**
 * Tag print options dialog — template, tag dimension, identifier medium,
 * border radius / ornaments, page size/margins. Opened before any tag batch
 * goes to the printer so the operator sets the sheet once per batch.
 */
export function TagPrintDialog({
  open,
  onOpenChange,
  options,
  onOptionsChange,
  count,
  onPrint,
  disabled,
}: TagPrintDialogProps) {
  const setPrintOption = <K extends keyof TagPrintOptions>(key: K, value: TagPrintOptions[K]) => {
    onOptionsChange({ ...options, [key]: value })
  }

  const updatePrintNumber = (
    key: 'tagWidthMm' | 'tagHeightMm' | 'tagPaddingMm' | 'tagMarginRightMm' | 'tagMarginBottomMm' | 'attachGapMm' | 'qrSize' | 'marginMm' | 'borderRadiusMm',
    raw: string,
  ) => {
    const parsed = Number(raw)
    onOptionsChange({ ...options, [key]: Number.isFinite(parsed) ? parsed : 0 })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="max-h-[85dvh]">
        <DialogHeader>
          <DialogTitle>Print linen tags</DialogTitle>
          <DialogDescription>
            Pick the template, tag dimension and identifier medium before the batch goes to the printer.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5">Template</p>
              <div className="flex gap-2">
                {(['classic', 'love'] as TagPrintTemplate[]).map(t => (
                  <Button key={t} type="button" variant={options.template === t ? 'primary' : 'secondary'} size="sm" onClick={() => setPrintOption('template', t)} aria-pressed={options.template === t}>
                    {t === 'classic' ? 'Classic' : 'Love Laundry'}
                  </Button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                {options.template === 'love'
                  ? 'Branded sheet — circular logo + ornaments top, QR/barcode middle, UID + organisation name bottom.'
                  : 'Plain black-sheet tag layout.'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5">Identifier medium</p>
              <div className="flex gap-2">
                {(['qr', 'barcode'] as TagPrintMiddle[]).map(m => (
                  <Button key={m} type="button" variant={options.middle === m ? 'primary' : 'secondary'} size="sm" onClick={() => setPrintOption('middle', m)} aria-pressed={options.middle === m}>
                    {m === 'qr' ? 'QR code' : 'Barcode'}
                  </Button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Choose whether the tag carries the QR code or the CODE128 barcode.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Tag width (mm)</label>
              <Input type="number" min={10} max={120} value={options.tagWidthMm ?? 63} onChange={e => updatePrintNumber('tagWidthMm', e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Tag height (mm)</label>
              <Input type="number" min={10} max={160} value={options.tagHeightMm ?? 33} onChange={e => updatePrintNumber('tagHeightMm', e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">QR size (px)</label>
              <Input type="number" min={21} max={256} value={options.qrSize ?? 50} onChange={e => updatePrintNumber('qrSize', e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Border radius (mm)</label>
              <Input type="number" min={0} max={20} value={options.borderRadiusMm ?? 0} onChange={e => updatePrintNumber('borderRadiusMm', e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Page size</label>
              <Select value={options.pageSize ?? 'A4'} onChange={e => onOptionsChange({ ...options, pageSize: e.target.value as TagPageSize })}>
                {TAG_PAGE_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
              </Select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5 block">Margin (mm)</label>
              <Input type="number" min={0} max={20} value={options.marginMm ?? 8} onChange={e => updatePrintNumber('marginMm', e.target.value)} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-1.5">Attach gap (mm)</label>
              <Input type="number" min={0} max={10} value={options.attachGapMm ?? 0} onChange={e => updatePrintNumber('attachGapMm', e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
              <input type="checkbox" checked={options.showHotelName ?? true} onChange={e => onOptionsChange({ ...options, showHotelName: e.target.checked })} className="accent-[var(--brand)] h-10 w-10" />
              Hotel / owner name
            </label>
            <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
              <input type="checkbox" checked={options.showId ?? true} onChange={e => onOptionsChange({ ...options, showId: e.target.checked })} className="accent-[var(--brand)] h-10 w-10" />
              UID (string + number id)
            </label>
            <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
              <input type="checkbox" checked={options.showBarcode ?? true} onChange={e => onOptionsChange({ ...options, showBarcode: e.target.checked })} className="accent-[var(--brand)] h-10 w-10" disabled={options.middle !== 'qr'} />
              Print barcode
            </label>
            <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
              <input type="checkbox" checked={options.ornaments ?? true} onChange={e => setPrintOption('ornaments', e.target.checked)} className="accent-[var(--brand)] h-10 w-10" disabled={options.template !== 'love'} />
              Decorative ornaments
            </label>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => { onOpenChange(false); onPrint() }} disabled={disabled || count < 1}>
            <Printer size={16} className="mr-2" /> Print {count} tag{count === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
