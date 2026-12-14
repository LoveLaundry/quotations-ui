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
import brandScriptFont from '../../../assets/fonts/Pacifico/Pacifico-Regular.ttf'

export interface PrintableTag {
  linen_id: string
  /** Static SVG markup for the QR code (generated outside this helper). */
  qrSvg: string
  /** Static SVG markup for the CODE128 barcode. */
  barcodeSvg: string
  /** Hotel / owner name printed under the UID. */
  hotel_name?: string
}

/** Resolve a bundled asset to an absolute URL the print window can load. */
function absoluteAssetUrl(path: string): string {
  if (typeof window === 'undefined') return path
  try {
    return new URL(path, window.location.href).href
  } catch {
    return path
  }
}

/** The Love Laundry mark served from public/icon.png. */
export function loveLogoUrl(): string {
  return absoluteAssetUrl('/icon.png')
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

const LOVE_TAG_DEFAULTS: TagDimensionDefaults & { template: TagPrintTemplate } = {
  template: 'love',
  // 1 x 1.5 in at 600 DPI (600 x 900 px design canvas), 2:3 portrait.
  tagWidthMm: 25.4,
  tagHeightMm: 38.1,
  tagPaddingMm: 0,
  tagMarginRightMm: 2,
  tagMarginBottomMm: 3,
  attachGapMm: 0,
  qrSize: 60,
  // The label draws its own red rounded border inside the vector canvas.
  border: 'none',
  borderRadiusMm: 0,
}

const CLASSIC_TAG_DEFAULTS: TagDimensionDefaults & { template: TagPrintTemplate } = {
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

/** Nest an SVG document inside another SVG at an exact position.
 *
 *  The inner viewBox is preserved, so the code keeps its quiet zone and stays
 *  a genuine vector QR (crisp modules at any print size). */
function placeSvg(inner: string, x: number, y: number, width: number, height: number): string {
  // A nested <svg> keeps its own viewBox and attributes (data-* hooks,
  // shape-rendering); only the placement and size are replaced.
  return inner.replace(/^<svg([^>]*)>/, (_match, attrs: string) => {
    const cleaned = attrs
      .replace(/\s(?:x|y|width|height)="[^"]*"/g, '')
      .replace(/\spreserveAspectRatio="[^"]*"/g, '')
    return `<svg${cleaned} x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet">`
  })
}

export interface LoveLabelContent {
  linenId: string
  hotelName?: string
  /** SVG markup for the identifier medium (QR code, or a CODE128 barcode). */
  codeSvg: string
  showId?: boolean
  showHotelName?: boolean
}

/**
 * The Love Laundry identification label on its 600 x 900 design canvas
 * (2:3 portrait, 1 x 1.5 in at 600 DPI). Every element sits at the reference
 * coordinates; the whole label is vector so it prints at any size.
 *
 *   45,60   510 x 797 red rounded border (#ED1C24, 3 px, r 9)
 *   96,91   heart mark (aspect preserved in the 163 x 107 box)
 *   299,126 script brand name
 *   80,228  443 x 441 QR code (square, centred)
 *   89,718  identification code, bold uppercase
 *   179,789 hotel name, bold uppercase, smaller
 */
export function loveLabelSvg(content: LoveLabelContent): string {
  const { linenId, hotelName, codeSvg } = content
  const showId = content.showId ?? true
  const showHotelName = content.showHotelName ?? true

  // Square QR centred in the reference box (443 x 441).
  const qrSize = 441
  const qrX = 80 + (443 - qrSize) / 2
  const qrY = 228

  const idLine = showId
    ? `<text class="tag-id" x="300" y="736" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="32" fill="#000000">${escapeHtml(linenId)}</text>`
    : ''
  const hotelLine = showHotelName && hotelName
    ? `<text class="tag-hotel" x="300" y="803" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="24" fill="#000000">${escapeHtml(hotelName.toUpperCase())}</text>`
    : ''

  return `<svg class="tag-label-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Linen label ${escapeHtml(linenId)}">
  <rect x="0" y="0" width="600" height="900" fill="#FFFFFF"/>
  <rect x="45" y="60" width="510" height="797" rx="9" ry="9" fill="none" stroke="#ED1C24" stroke-width="3"/>
  <image href="${loveLogoUrl()}" x="96" y="91" width="163" height="107" preserveAspectRatio="xMinYMid meet"/>
  <text class="tag-brand-script" x="299" y="153" dominant-baseline="central" font-family="'Pacifico', 'Brush Script MT', 'Segoe Script', cursive" font-size="38" fill="#000000">LoveLaundry</text>
  ${placeSvg(codeSvg, qrX, qrY, qrSize, qrSize)}
  ${idLine}
  ${hotelLine}
  </svg>`
}

/** Render a CODE128 barcode to a static SVG string (browser only input element). */
export function barcodeSvgString(value: string, height = 30): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  JsBarcode(svg, value, { format: 'CODE128', width: 1.5, height, displayValue: false, margin: 0 })
  return svg.outerHTML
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
    // Exact vector recreation of the reference label; the middle medium is
    // the QR by default and a CODE128 only when the operator explicitly
    // picks it (never both).
    return `
  <div class="tag-card" data-template="love">
  ${loveLabelSvg({
    linenId: tag.linen_id,
    hotelName: tag.hotel_name,
    codeSvg: resolved.middle === 'qr' ? tag.qrSvg : tag.barcodeSvg,
    showId: resolved.showId,
    showHotelName: resolved.showHotelName,
  })}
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
  @font-face {
  font-family: 'Pacifico';
  src: url('${absoluteAssetUrl(brandScriptFont)}') format('truetype');
  font-display: block;
  }
  /* The label is one vector canvas: it draws its own border, so the card
     only supplies the physical size. */
  .tag-card[data-template="love"] { padding: 0; border: none; border-radius: 0; }
  .tag-card[data-template="love"] .tag-label-svg { display: block; width: 100%; height: 100%; }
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
  // A missing logo must not block the batch: print without it.
  if (img.complete) {
    if (img.naturalWidth === 0) return Promise.resolve();
    return typeof img.decode === 'function' ? img.decode() : Promise.resolve();
  }
  return new Promise(function(resolve) {
    img.addEventListener('load', function() { resolve(img); }, { once: true });
    img.addEventListener('error', function() { resolve(); }, { once: true });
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
</script></body></html>`
}
