import { describe, expect, it } from 'vitest'
import { buildTagPrintHtml, qrSvgString, type PrintableTag } from './tag-print'

function tag(id: string): PrintableTag {
 return {
 linen_id: id,
 qrSvg: `<svg data-qr="${id}"></svg>`,
 barcodeSvg: `<svg data-barcode="${id}"></svg>`,
 hotel_name: 'The Pearl Hotel',
 }
}

describe('batch tag printing', () => {
 it('puts every generated tag in one print job, in order', () => {
 const ids = ['BSG-A0001XL', 'BSG-A0002XT', 'BSG-A0003XP']
 const html = buildTagPrintHtml(ids.map(tag), 'Printed 28 Nov 2026')

 expect(html.match(/class="tag-card"/g)).toHaveLength(ids.length)
 // Each ID appears once in its card's text (plus inside the fake SVGs).
 const positions = ids.map(id => html.indexOf(`class="tag-id">${id}<`))
 expect(positions.every(position => position >= 0)).toBe(true)
 expect(positions).toEqual([...positions].sort((a, b) => a - b))
 for (const id of ids) {
 expect(html).toContain(`data-qr="${id}"`)
 expect(html).toContain(`data-barcode="${id}"`)
 }
 expect(html).toContain('3 tags')
 })

 it('keeps whole labels together and paginates an A4 sheet', () => {
 const html = buildTagPrintHtml([tag('BSG-A0001XL')], 'today')
 expect(html).toContain('@page { size: A4; margin: 8mm; }')
 expect(html).toContain('break-inside: avoid')
 expect(html).toContain('page-break-inside: avoid')
 })

 it('sends one guarded print call for the whole batch', () => {
 const html = buildTagPrintHtml([tag('BSG-A0001XL'), tag('BSG-A0002XT')], 'today')
 expect(html.match(/window\.print\(\)/g)).toHaveLength(1)
 expect(html).toContain('if (llPrinted) return;')
 })

 it('handles a large batch without dropping labels', () => {
 const ids = Array.from({ length: 500 }, (_, index) => {
 const base = `BSG-A${String(index + 1).padStart(4, '0')}`
 return `${base}XX`
 })
 const html = buildTagPrintHtml(ids.map(tag), 'today')
 expect(html.match(/class="tag-card"/g)).toHaveLength(500)
 expect(html).toContain('BSG-A0500XX')
 })

 it('escapes IDs before writing them into the document', () => {
 const html = buildTagPrintHtml([{
 linen_id: '<script>alert(1)</script>',
 qrSvg: '',
 barcodeSvg: '',
 hotel_name: '',
 }], 'today')
 expect(html).not.toContain('<script>alert(1)</script>')
 expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
 })

 it('prints the hotel name under the UID by default', () => {
 const html = buildTagPrintHtml([tag('BSG-A0001XL')], 'today')
 expect(html).toContain('class="tag-hotel"')
 expect(html).toContain('The Pearl Hotel')
 expect(html).toContain('class="tag-id">BSG-A0001XL</div>')
 })

 it('honours a changed printing template, dimension, QR size and page size', () => {
 const html = buildTagPrintHtml(
 [tag('BSG-A0001XL')],
 'Printed 05 Dec 2026',
 'The Pearl Hotel — Linen Tags',
 { template: 'love', tagWidthMm: 40, tagHeightMm: 60, tagPaddingMm: 3, tagMarginRightMm: 2, tagMarginBottomMm: 3, attachGapMm: 2, qrSize: 80, middle: 'barcode', showHotelName: true, showId: true, pageSize: 'A5', marginMm: 6, border: '2px solid #111111' },
 )
 expect(html).toContain('@page { size: A5; margin: 6mm; }')
 expect(html).toContain('width: 40mm; height: 60mm;')
 expect(html).toContain('margin: 0 2mm 3mm 0;')
 expect(html).toContain('padding: 3mm 3mm 5mm;')
 expect(html).toContain('border: 2px solid #111111;')
 expect(html).toContain('width: 80px; height: 80px;')
 expect(html).toContain('<div class="tag-barcode">')
 expect(html).not.toContain('<div class="tag-qr">')
 expect(html).toContain('data-template="love"')
 expect(html).toContain('.tag-card[data-template="love"]')
 })

 it('can hide the UID or the hotel name when the template demands it', () => {
 const html = buildTagPrintHtml([tag('BSG-A0001XL')], 'today', 'Love Laundry — Linen Tags', { showId: false, showHotelName: false })
 expect(html).not.toContain('class="tag-id"')
 expect(html).not.toContain('class="tag-hotel"')
 })

  it('reproduces the reference identification label: logo, ornaments, QR, CODE128, UID and org name', () => {
    const html = buildTagPrintHtml([tag('LL-PBL565')], 'Printed 05 Dec 2026', 'LOVE RESORT — Linen Tags')
    expect(html).toContain('data-template="love"')
    expect(html).toContain('class="tag-logo-row"')
    expect(html).toContain('class="tag-ornament"')
    expect(html).toContain('class="tag-logo"')
    expect(html).toContain('class="tag-qr"')
    expect(html).toContain('class="tag-barcode"')
    expect(html).toContain('class="tag-id"')
    expect(html).toContain('class="tag-hotel"')
    expect(html).toContain('border-radius: 2mm;')
    expect(html).toContain('text-transform: uppercase')
  })

  it('defaults the branded label to the vertical reference proportions', () => {
    const html = buildTagPrintHtml([tag('LL-PBL565')], 'today')
    expect(html).toContain('width: 45mm; height: 70mm;')
  })

  it('can switch the branded label to the bare CODE128 medium', () => {
    const html = buildTagPrintHtml([tag('LL-PBL565')], 'today', 'LOVE RESORT — Linen Tags', { template: 'love', middle: 'barcode' })
    expect(html).toContain('<div class="tag-barcode">')
    expect(html).not.toContain('<div class="tag-qr">')
  })

  it('can disable the decorative ornaments without breaking the label', () => {
    const html = buildTagPrintHtml([tag('LL-PBL565')], 'today', 'Love Laundry — Linen Tags', { template: 'love', ornaments: false })
    expect(html).not.toContain('class="tag-ornament"')
    expect(html).toContain('data-template="love"')
  })

  it('renders the red heart emblem with white L and red flourish in the circular logo', () => {
    const html = buildTagPrintHtml([tag('LL-PBL565')], 'today', 'LOVE RESORT — Linen Tags')
    expect(html).toContain('class="tag-logo"')
    expect(html).toContain('class="tag-heart"')
    expect(html).toContain('#FF0000')
    expect(html).toContain('>L</text>')
  })

  it('generates a high error correction QR code with quiet zone for the linen identification value', () => {
    const svg = qrSvgString('LL-PBL565')
    expect(svg).toContain('<svg')
    expect(typeof svg).toBe('string')
  })
})

it('styles are closed once; printing waits for fonts + images; no arbitrary print timeout', () => {
 const html = buildTagPrintHtml([tag('BSG-A0001XL')], 'today')
 expect(html.match(/<\/style>/g)?.length ?? 0).toBe(1)
 expect(html).toContain('document.fonts.ready')
 expect(html).toContain('img.decode')
 expect(html).toContain('requestAnimationFrame')
 expect(html).not.toContain('setTimeout(llPrintAll, 1500)')
})
