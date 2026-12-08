/**
 * One print job for every generated linen tag.
 *
 * The generator used to collect QR SVGs from the preview DOM one card at a
 * time. A batch of hundreds (or the 10,000 the API allows) made that loop
 * re-render the whole preview on every capture, so the print button often stayed
 * on"Loading..." forever. Here the print document is built from plain strings
 * in one pass: every tag goes into the same job, in order, with no dependency
 * on what the preview has rendered.
 *
 * The document is fully driven by {@link TagPrintOptions}: the operator can
 * change the printing template (classic vs. the Love Laundry branded sheet),
 * the tag dimension (mm), the QR/barcode size, the middle identifier medium,
 * the printed hotel name, the page size/margins and the border. Defaults are
 * the original production layout, so older callers keep printing identically.
 */

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QRCodeSVG } from 'qrcode.react'
import JsBarcode from 'jsbarcode'

export interface PrintableTag {
  linen_id: string
  /** Static SVG markup for the QR code (generated outside this helper). */
  qrSvg: string
  /** Static SVG markup for the CODE128 barcode. */
  barcodeSvg: string
  /** Hotel / owner name printed under the UID. */
  hotel_name?: string
  /** Initial shown inside the circular logo; hotels can supply their own mark. */
  logoText?: string
}

export type TagPrintTemplate = 'classic' | 'love'

export type TagPrintMiddle = 'qr' | 'barcode'

export const TAG_PAGE_SIZES = ['A4', 'A5', 'Letter'] as const
export type TagPageSize = (typeof TAG_PAGE_SIZES)[number]

export interface TagPrintOptions {
  /** `classic` keeps the original plain black-sheet layout; `love` is the
   *  Love Laundry branded sheet (circular logo + ornaments, QR/barcode middle,
   *  UID + organisation name bottom). */
  template?: TagPrintTemplate
  printedDate?: string
  title?: string
  /** Tag sheet dimension in millimetres (width x height). */
  tagWidthMm?: number
  tagHeightMm?: number
  /** Inner padding of a tag card in mm. */
  tagPaddingMm?: number
  /** Horizontal gap between tags in mm. */
  tagMarginRightMm?: number
  /** Vertical gap between tags in mm. */
  tagMarginBottomMm?: number
  /** Extra bottom space in a tag card in mm. */
  attachGapMm?: number
  /** QR code size in px (the SVG scales from its viewBox). */
  qrSize?: number
  /** Middle identifier medium: the QR code or the CODE128 barcode. */
  middle?: TagPrintMiddle
  /** Print the CODE128 strip next to the QR when the middle medium is the QR. */
  showBarcode?: boolean
  /** Print the hotel / owner name under the UID. */
  showHotelName?: boolean
  /** Print the UID (string + number id) line. */
  showId?: boolean
  pageSize?: TagPageSize
  /** @page margin in mm. */
  marginMm?: number
  /** CSS border shorthand for the tag card. */
  border?: string
  /** Corner radius of the outer border in mm (rounded label corners). */
  borderRadiusMm?: number
  /** Show the symmetric floral/swirl ornaments flanking the circular logo. */
  ornaments?: boolean
}

export interface ResolvedTagPrintOptions extends Required<TagPrintOptions> {
  printedDate: string
  title: string
}

interface TagDimensionDefaults {
  tagWidthMm: number
  tagHeightMm: number
  tagPaddingMm: number
  tagMarginRightMm: number
  tagMarginBottomMm: number
  attachGapMm: number
  qrSize: number
  border: string
  borderRadiusMm: number
}

const LOVE_TAG_DEFAULTS: TagDimensionDefaults & { template: TagPrintTemplate; ornaments: boolean } = {
  template: 'love',
  tagWidthMm: 45,
  tagHeightMm: 70,
  tagPaddingMm: 3,
  tagMarginRightMm: 2,
  tagMarginBottomMm: 3,
  attachGapMm: 1,
  qrSize: 60,
  border: '2px solid #000000',
  borderRadiusMm: 2,
  ornaments: true,
}

const CLASSIC_TAG_DEFAULTS: TagDimensionDefaults & { template: TagPrintTemplate; ornaments: boolean } = {
  template: 'classic',
  tagWidthMm: 63,
  tagHeightMm: 33,
  tagPaddingMm: 2.5,
  tagMarginRightMm: 1,
  tagMarginBottomMm: 2.5,
  attachGapMm: 0,
  qrSize: 50,
  border: '2px solid #000000',
  borderRadiusMm: 0,
  ornaments: false,
}

function resolveTagDimensions(
  template: TagPrintTemplate,
  options: TagPrintOptions,
): TagDimensionDefaults {
  const base = template === 'love' ? LOVE_TAG_DEFAULTS : CLASSIC_TAG_DEFAULTS
  return {
    tagWidthMm: options.tagWidthMm ?? base.tagWidthMm,
    tagHeightMm: options.tagHeightMm ?? base.tagHeightMm,
    tagPaddingMm: options.tagPaddingMm ?? base.tagPaddingMm,
    tagMarginRightMm: options.tagMarginRightMm ?? base.tagMarginRightMm,
    tagMarginBottomMm: options.tagMarginBottomMm ?? base.tagMarginBottomMm,
    attachGapMm: options.attachGapMm ?? base.attachGapMm,
    qrSize: options.qrSize ?? base.qrSize,
    border: options.border ?? base.border,
    borderRadiusMm: options.borderRadiusMm ?? base.borderRadiusMm,
  }
}

export function resolveTagPrintOptions(options: TagPrintOptions = {}): ResolvedTagPrintOptions {
  const template = options.template ?? 'love'
  const dimensions = resolveTagDimensions(template, options)
  return {
    template,
    ...dimensions,
    ornaments: options.ornaments ?? (template === 'love'),
    printedDate: options.printedDate ?? '',
    title: options.title ?? 'Love Laundry — Linen Tags',
    middle: options.middle ?? 'qr',
    showBarcode: options.showBarcode ?? true,
    showHotelName: options.showHotelName ?? true,
    showId: options.showId ?? true,
    pageSize: options.pageSize ?? 'A4',
    marginMm: options.marginMm ?? 8,
  }
}

/** Escape text before it is written into the print document. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Render the QR code to a static SVG string (browser + node SSR both work). */
export function qrSvgString(value: string, size = 60, level: 'L' | 'M' | 'Q' | 'H' = 'H'): string {
  return renderToStaticMarkup(createElement(QRCodeSVG, { value, size, level, includeMargin: true }))
}

/** Render a CODE128 barcode to a static SVG string (browser only input element). */
export function barcodeSvgString(value: string, height = 30): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svg, value, { format: 'CODE128', width: 1.5, height, displayValue: false, margin: 0 })
  return svg.outerHTML
}

/** Symmetrical black floral scrollwork flourish on one side of the circular
 *  logo. The ornament begins near the logo and extends outward horizontally with
 *  a curved scroll and leaf-like tip. */
function ornamentSvg(side: 'left' | 'right'): string {
  const left = `<path d="M20 11 C 13 13, 8 8, 10 2" fill="none" stroke="#000000" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="11.6" cy="5.2" rx="2.4" ry="1.15" fill="#000000" transform="rotate(-38 11.6 5.2)"/>`
  const right = `<path d="M20 11 C 27 13, 32 8, 30 2" fill="none" stroke="#000000" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="18.4" cy="5.2" rx="2.4" ry="1.15" fill="#000000" transform="rotate(38 18.4 5.2)"/>`
  const inner = side === 'left' ? left : right
  return `<svg class="tag-ornament-svg" viewBox="0 0 40 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`
}

/** Red heart emblem with white "L" and red surround flourish — the Love Laundry
 *  logo inside the thin black circular outline. */
function heartSvg(): string {
  return `<svg class="tag-heart" viewBox="0 0 24 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M12 18 C 7.5 13, 4 9.5, 4 6 C 4 3.2, 6.4 1.6, 9 1.6 C 10.5 1.6, 11.8 2.3, 12 3.5 C 12.2 2.3, 13.5 1.6, 15 1.6 C 17.6 1.6, 20 3.2, 20 6 C 20 9.5, 16.5 13, 12 18 Z" fill="#FF0000"/>
  <path d="M12 16.4 C 8.4 14, 5.6 10.6, 6.6 7 C 7.6 3.6, 12.4 3.6, 13.4 7 C 14.4 10.6, 11.6 14, 12 16.4 Z" fill="none" stroke="#FF0000" stroke-width="0.9"/>
  <text x="12" y="9.8" text-anchor="middle" dominant-baseline="central" font-family="Courier New, monospace" font-weight="bold" font-size="6" fill="#FFFFFF">L</text>
</svg>`
}

/**
 * Send the finished print document to the system print dialog. `window.open`
 * keeps the operator's context; a hidden off-screen iframe is the fallback when
 * the popup is blocked, and the guard inside the document prevents double-sends.
 */
export function openTagPrintWindow(html: string): boolean {
  const printWindow = window.open('', '_blank')
  if (printWindow) {
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
    return true
  }
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.position = 'fixed'
  frame.style.width = '0'
  frame.style.height = '0'
  frame.style.border = '0'
  document.body.appendChild(frame)
  const frameDocument = frame.contentWindow?.document
  if (!frameDocument) {
    frame.remove()
    return false
  }
  frameDocument.open()
  frameDocument.write(html)
  frameDocument.close()
  frame.contentWindow?.focus()
  frame.contentWindow?.addEventListener('afterprint', () => frame.remove(), { once: true })
  return true
}

/** One printable label. */
function tagCardHtml(tag: PrintableTag, resolved: ResolvedTagPrintOptions): string {
  const qrBlock = resolved.middle === 'qr' ? `<div class="tag-qr">${tag.qrSvg}</div>` : ''
  const barcodeBlock =
    resolved.middle === 'barcode' || (resolved.middle === 'qr' && resolved.showBarcode)
      ? `<div class="tag-barcode">${tag.barcodeSvg}</div>`
      : ''
  const middle = [qrBlock, barcodeBlock].filter(Boolean).join('\n  ')
  const idLine = resolved.showId
    ? `<div class="tag-id">${escapeHtml(tag.linen_id)}</div>`
    : ''
  const hotelLine = resolved.showHotelName && tag.hotel_name
    ? `<div class="tag-hotel">${escapeHtml(tag.hotel_name)}</div>`
    : ''

  if (resolved.template === 'love') {
    const qr = resolved.middle === 'qr'
    const barcode = resolved.middle === 'barcode' || (qr && resolved.showBarcode)
    const ornaments = resolved.ornaments
      ? `<div class="tag-logo-row"><div class="tag-ornament">${ornamentSvg('left')}</div><div class="tag-logo">${heartSvg()}</div><div class="tag-ornament">${ornamentSvg('right')}</div></div>`
      : `<div class="tag-logo-row"><div class="tag-logo">${heartSvg()}</div></div>`
    const loveMiddle = [qr ? `<div class="tag-qr">${tag.qrSvg}</div>` : '', barcode ? `<div class="tag-barcode">${tag.barcodeSvg}</div>` : '']
      .filter(Boolean)
      .join('\n  ')
    return `
  <div class="tag-card" data-template="love">
  <div class="tag-inner">
  ${ornaments}
  ${loveMiddle}
  ${idLine}
  ${hotelLine}
  </div>
  </div>`
  }

  return `
  <div class="tag-card">
  <div class="tag-brand">LOVE LAUNDRY</div>
  ${middle}
  ${idLine}
  ${hotelLine}
  </div>`
}

function buildTagPrintStyle(resolved: ResolvedTagPrintOptions): string {
  const bottomPadding = resolved.tagPaddingMm + resolved.attachGapMm
  const identifierSvgWidth = resolved.middle === 'barcode' ? '80%' : `${resolved.qrSize}px`
  const barcodeHeight = resolved.middle === 'barcode' ? `${resolved.qrSize}px` : '22px'

  const loveOverrides = `
  .tag-card[data-template="love"] { display: flex; flex-direction: column; align-items: center; }
  .tag-card[data-template="love"] .tag-inner { display: flex; flex-direction: column; align-items: center; gap: 1mm; }
  .tag-card[data-template="love"] .tag-logo-row { display: flex; align-items: center; justify-content: center; gap: 2mm; }
  .tag-card[data-template="love"] .tag-ornament { width: 9mm; height: 9mm; }
  .tag-card[data-template="love"] .tag-ornament svg { width: 100%; height: 100%; }
  .tag-card[data-template="love"] .tag-logo { width: 7mm; height: 7mm; border: 1.5px solid #000; border-radius: 50%; background: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .tag-card[data-template="love"] .tag-heart { width: 4.2mm; height: 4.2mm; display: block; }
  .tag-card[data-template="love"] .tag-qr { line-height: 0; }
  .tag-card[data-template="love"] .tag-qr svg { display: block; width: ${resolved.qrSize}px; height: ${resolved.qrSize}px; }
  .tag-card[data-template="love"] .tag-barcode { width: 70%; line-height: 0; }
  .tag-card[data-template="love"] .tag-barcode svg { width: 100%; height: 22px; }
  .tag-card[data-template="love"] .tag-id { margin-top: 0.5mm; font-size: 8px; font-weight: bold; letter-spacing: 1px; text-transform: uppercase; font-family: 'Courier New', monospace; }
  .tag-card[data-template="love"] .tag-hotel { margin-top: 0.5mm; font-size: 7px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; text-align: center; font-family: Georgia, 'Times New Roman', serif; }
  `

  return ` @page { size: ${resolved.pageSize}; margin: ${resolved.marginMm}mm; }
  body { margin: 0; font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; }
  .print-header {
  display: flex; justify-content: space-between; align-items: center;
  border-bottom: 2px solid #000; padding-bottom: 2mm; margin-bottom: 4mm;
  font-size: 10px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;
  }
  .print-header .muted { font-weight: normal; color: #444; letter-spacing: 0; text-transform: none; }
  /* Inline blocks paginate reliably; flex/grid rows are often clipped at a
     page boundary by browser print engines. */
  .tags-grid { font-size: 0; }
  .tag-card {
  display: inline-block; vertical-align: top;
  width: ${resolved.tagWidthMm}mm; height: ${resolved.tagHeightMm}mm;
  margin: 0 ${resolved.tagMarginRightMm}mm ${resolved.tagMarginBottomMm}mm 0;
  padding: ${resolved.tagPaddingMm}mm ${resolved.tagPaddingMm}mm ${bottomPadding}mm;
  border: ${resolved.border}; border-radius: ${resolved.borderRadiusMm}mm; box-sizing: border-box; background: #FFF;
  break-inside: avoid; page-break-inside: avoid;
  }
  .tag-brand { font-size: 7px; font-weight: bold; text-transform: uppercase; letter-spacing: 2px; font-family: 'Courier New', monospace; }
  .tag-qr { line-height: 0; }
  .tag-qr svg { display: block; width: ${resolved.qrSize}px; height: ${resolved.qrSize}px; }
  .tag-barcode { width: ${identifierSvgWidth}; line-height: 0; }
  .tag-barcode svg { width: 100%; height: ${barcodeHeight}; }
  .tag-id { margin-top: 1mm; font-size: 9px; font-weight: bold; letter-spacing: 1px; font-family: 'Courier New', monospace; }
  .tag-hotel { margin-top: 1mm; font-size: 8px; font-weight: normal; color: #444; letter-spacing: 0.5px; text-transform: uppercase; }
  .page-note { clear: both; font-size: 8px; color: #666; margin-top: 4mm; }
  ${loveOverrides}`
}

/**
 * Build a complete, self-contained HTML document containing all the tags.
 * Kept free of DOM and React so it can be unit tested and reused by the print
 * button and any future "download labels" action.
 */
export function buildTagPrintHtml(
  tags: PrintableTag[],
  printedDate: string,
  title = 'Love Laundry — Linen Tags',
  options: TagPrintOptions = {},
): string {
  const resolved = resolveTagPrintOptions({ ...options, printedDate, title })
  const cards = tags.map(tag => tagCardHtml(tag, resolved)).join('')

  return `<!DOCTYPE html>
<html><head><title>Linen Tags</title>
<style>
${buildTagPrintStyle(resolved)}
</style></head><body>
<div class="print-header"><span>${escapeHtml(resolved.title)}</span><span class="muted">${escapeHtml(resolved.printedDate)} · ${tags.length} tag${tags.length === 1 ? '' : 's'}</span></div>
<div class="tags-grid">${cards}
</div>
<div class="page-note">One label per linen item. Scan only tags carrying a current checksummed ID.</div>
<script>
// Inline SVGs need no network load; one print call covers the whole batch.
// The guard makes sure the batch is never sent to the printer twice.
var llPrinted = false;
function llPrintAll() {
if (llPrinted) return;
llPrinted = true;
var fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
var imagesReady = Array.prototype.map.call(document.images, function(img) {
  if (img.complete) {
    if (img.naturalWidth === 0) return Promise.reject(new Error('Image failed to load'));
    return typeof img.decode === 'function' ? img.decode() : Promise.resolve();
  }
  return new Promise(function(resolve, reject) {
    img.addEventListener('load', function() { resolve(img); }, { once: true });
    img.addEventListener('error', reject, { once: true });
  }).then(function(loadedImg) {
    return typeof loadedImg.decode === 'function' ? loadedImg.decode() : undefined;
  });
});
Promise.all([fontsReady].concat(imagesReady)).then(function() {
  return new Promise(function(resolve) {
    requestAnimationFrame(function() { requestAnimationFrame(resolve); });
  });
}).then(function() {
  window.print();
}).catch(function(error) {
  var message = document.createElement('p');
  message.id = 'label-print-error';
  message.textContent = 'Printing blocked: required fonts or images failed to load.';
  message.style.color = '#D3121A';
  document.body.insertBefore(message, document.body.firstChild);
  throw error;
});
}
if (document.readyState === 'complete') llPrintAll();
else window.addEventListener('load', llPrintAll);
<\/script></body></html>`
}
