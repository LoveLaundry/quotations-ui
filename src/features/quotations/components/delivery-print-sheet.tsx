import React from 'react'
import type { Delivery, GatePass } from '../../../types/operations'
import { formatCalendarDate } from '../../../lib/time'

/**
 * General Linen Delivery Format — 2-page register matching the company's
 * paper form. Page 1 covers household/bed linen, page 2 staff & uniform
 * items. Each page repeats the hotel header and ends with signature lines.
 *
 * Columns follow the paper layout:
 *   No | Item | Previous Balance (Old/New) | Received (Old/New) |
 *   Delivery (Old/New) | Current Balance | Remark
 *
 * Quantities from the delivery are prefilled into DELIVERY → New (clean
 * linen issued to the hotel). Balance columns stay blank for handwriting.
 * System items that are not on the paper list are appended into the blank
 * numbered rows, then as extra rows if needed.
 */

const PAGE1_ITEMS = [
 'Bed Sheets (S)', 'Bed Sheets (D)', 'Duvet Covers (S)', 'Duvet Covers (D)',
 'Pillow Cases', 'Pillow Protectors', 'Mattress Protectors', 'Bed Runners',
 'Blankets', 'Bedside Rugs', 'Bath Towels', 'Face Towels', 'Bath Mats',
 'Hand Towels', 'Pool Towels', 'Bath Robes', 'Table Clothes', 'Chair Covers',
 'Table Runners', 'Napkins White', 'Napkins Black', 'Napkins Brown',
 'Table Clothes White', 'Table Clothes Black', 'Table Mats', 'Tray Clothes',
 'Slip Clothes', 'Rexing Cushion Cover', 'Setting Clothes White',
 'Setting Clothes Black', 'Room Curtains', 'Balcony Curtains', 'SPA Bed Sheets',
 'SPA Bath Towels', 'SPA Face Towels', 'SPA Hand Towels', 'SPA Bath Mats',
 'Dusters', 'Bed Covers', 'Cushion Covers',
]

const PAGE2_ITEMS = [
 'Shirts', 'T-Shirts', 'Trousers', 'Shorts', 'Blouses', 'Wraparounds',
 'Chef Coats White', 'Chef Coats Black', 'Aprons', 'Overalls',
 'Napkins White', 'Napkins Black', 'Napkins Brown', 'Napkins Maroon',
 'Napkins Batik', 'Napkins Red', 'Napkins Ash', 'Napkins Orange', 'Sarongs',
 'Satin Clothes', 'Table Clothes White', 'Table Clothes Black',
 'Table Clothes Brown', 'Table Clothes Maroon', 'Table Clothes Batik',
 'Table Clothes Red', 'Table Clothes Ash', 'Table Clothes Orange', 'Dusters',
 'Slip Clothes', 'Mop Heads', 'Chair Covers White', 'Chair Covers Black',
 'Table Runners', 'Curtains', 'Caps', 'Santa Kits', 'Ties', 'Frill Cloths',
 'Chef Hats',
]

// Blank numbered rows on the paper form, used for system items not listed.
const BLANK_ROWS_PER_PAGE = 9 // rows 42–50 on each page

const norm = (s?: string | null) =>
 (s ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[()]/g, '').trim()

const deliveryPrintStyles = `
 @media print {
 .dls-page { margin: 0; padding: 0; width: 100%; min-height: auto; }
 @page { size: A4; margin: 0; }
 .no-print { display: none !important; }
 .dls-sheet { page-break-after: always; }
 .dls-sheet:last-child { page-break-after: auto; }
 }
 @page { size: A4; margin: 0; }
 .dls-page {
 font-family: "Spectral", Georgia, serif;
 color: #000000;
 background: #FFFFFF;
 }
 .dls-sheet {
 width: 210mm;
 min-height: 297mm;
 padding: 10mm 8mm;
 box-sizing: border-box;
 font-size: 9px;
 line-height: 1.25;
 }
 .dls-header {
 display: flex;
 justify-content: space-between;
 align-items: center;
 border-bottom: 2px solid #000000;
 padding-bottom: 5px;
 margin-bottom: 6px;
 }
 .dls-company {
 text-align: center;
 flex: 1;
 }
 .dls-company-name {
 font-size: 20px;
 font-weight: 800;
 text-transform: uppercase;
 letter-spacing: 2px;
 margin: 0;
 line-height: 1.1;
 }
 .dls-company-addr {
 font-size: 10px;
 margin: 1px 0 0 0;
 }
 .dls-head-fields {
 display: flex;
 gap: 14px;
 font-size: 9px;
 font-weight: 700;
 margin-bottom: 6px;
 }
 .dls-head-fields span { white-space: nowrap; }
 .dls-items-table {
 width: 100%;
 border-collapse: collapse;
 border: 1.5px solid #000000;
 font-size: 8px;
 }
 .dls-items-table th,
 .dls-items-table td {
 border: 1px solid #000000;
 padding: 1.5px 2px;
 height: 15px;
 vertical-align: middle;
 }
 .dls-items-table thead th {
 font-weight: 800;
 text-align: center;
 background: #f2f2f2;
 }
 .dls-group { border-bottom: 1px solid #000000; }
 .dls-col-no { width: 16px; text-align: center; }
 .dls-col-item { text-align: left; }
 .dls-col-num { width: 17px; text-align: center; }
 .dls-col-bal { width: 15px; text-align: center; }
 .dls-col-remark { width: 42px; }
 .dls-spec {
 display: block;
 font-size: 7px;
 font-weight: 400;
 font-style: italic;
 }
 .dls-sig {
 display: flex;
 justify-content: space-between;
 margin-top: 26px;
 font-size: 9px;
 font-weight: 700;
 text-align: center;
 }
 .dls-sig-box { width: 180px; }
 .dls-sig-line {
 border-top: 1.5px dotted #000000;
 padding-top: 3px;
 }
`

interface Row {
 name: string
 spec?: string
 qtyNew?: number
 extra?: boolean
}

const DeliveryRegisterPage: React.FC<{
 rows: Row[]
 startNo: number
 hotelName: string
 deliveryDate: string
 receivedDate: string
 gatePass: string
 sheetIndex: number
}> = ({ rows, startNo, hotelName, deliveryDate, receivedDate, gatePass, sheetIndex }) => (
 <div className="dls-sheet">
 <div className="dls-header">
 <div style={{ width: 60 }} />
 <div className="dls-company">
 <h1 className="dls-company-name">Love Laundry</h1>
 <p className="dls-company-addr">Medagama, Panirendawa — Reg. No: 40-3064</p>
 </div>
 <div style={{ width: 60, fontSize: 8, textAlign: 'right' }}>Sheet {sheetIndex} of 2</div>
 </div>

 <div className="dls-head-fields">
 <span>Hotel Name: {hotelName}</span>
 <span>Delivery Date: {deliveryDate}</span>
 <span>Received Date: {receivedDate}</span>
 <span>Gate Pass / ALRS: {gatePass}</span>
 </div>

 <table className="dls-items-table">
 <thead>
 <tr>
 <th rowSpan={2} className="dls-col-no">No</th>
 <th rowSpan={2} className="dls-col-item">Item</th>
 <th colSpan={2} className="dls-group">Previous Balance</th>
 <th colSpan={2} className="dls-group">Received Amount</th>
 <th colSpan={2} className="dls-group">Delivery Amount</th>
 <th rowSpan={2}>Current Balance</th>
 <th rowSpan={2} className="dls-col-remark">Remark</th>
 </tr>
 <tr>
 <th className="dls-col-bal">Old</th>
 <th className="dls-col-bal">New</th>
 <th className="dls-col-bal">Old</th>
 <th className="dls-col-bal">New</th>
 <th className="dls-col-bal">Old</th>
 <th className="dls-col-bal">New</th>
 </tr>
 </thead>
 <tbody>
 {rows.map((row, i) => (
 <tr key={`${row.name}-${i}`}>
 <td className="dls-col-no">{startNo + i}</td>
 <td className="dls-col-item">
 {row.name}
 {row.spec ? <span className="dls-spec">{row.spec}</span> : null}
 </td>
 <td className="dls-col-bal" />
 <td className="dls-col-bal" />
 <td className="dls-col-bal" />
 <td className="dls-col-bal" />
 <td className="dls-col-bal" />
 <td className="dls-col-bal" style={row.qtyNew ? { fontWeight: 800 } : undefined}>
 {row.qtyNew ?? ''}
 </td>
 <td />
 <td className="dls-col-remark" />
 </tr>
 ))}
 </tbody>
 </table>

 <div className="dls-sig">
 <div className="dls-sig-box"><div className="dls-sig-line">Laundry Manager</div></div>
 <div className="dls-sig-box"><div className="dls-sig-line">Linen Room Supervisor</div></div>
 </div>
 </div>
)

export const DeliveryPrintSheet = React.forwardRef<HTMLDivElement, { delivery: Delivery; gp?: GatePass }>(
 ({ delivery, gp }, ref) => {
 const items = delivery.items ?? []
 const gatePassNumber = gp?.gate_pass_number ?? delivery.gate_pass_id.slice(-8).toUpperCase()
 const deliveryDate = formatCalendarDate(delivery.delivery_date)
 const hotelName = delivery.client_name || ''

 // Match delivery lines onto the paper catalogue by normalised name.
 const used = new Set<number>()
 const qtyByIndex = new Map<number, { qty: number; spec?: string }>()
 const extras: Row[] = []

 items.forEach((item) => {
 const key = norm(item.item_name)
 const idx = [...PAGE1_ITEMS, ...PAGE2_ITEMS].findIndex(
 (name, i) => !used.has(i) && norm(name) === key,
 )
 if (idx >= 0) {
 used.add(idx)
 qtyByIndex.set(idx, { qty: item.quantity || 0, spec: item.specification || undefined })
 } else {
 extras.push({ name: item.item_name, spec: item.specification || undefined, qtyNew: item.quantity ?? undefined, extra: true })
 }
 })

 const buildRows = (catalog: string[], offset: number, blankAllowance: number): Row[] => {
 const rows: Row[] = catalog.map((name, i) => {
 const hit = qtyByIndex.get(offset + i)
 return { name, spec: hit?.spec, qtyNew: hit?.qty || undefined }
 })
 // Fill the paper form's blank numbered rows with unlisted system items.
 const take = Math.min(blankAllowance, extras.length)
 for (let i = 0; i < take; i++) {
 const ex = extras.shift()
 if (ex) rows.push(ex)
 }
 return rows
 }

 const page1Rows = buildRows(PAGE1_ITEMS, 0, BLANK_ROWS_PER_PAGE)
 const page2Rows = buildRows(PAGE2_ITEMS, PAGE1_ITEMS.length, BLANK_ROWS_PER_PAGE)
 // Anything left over gets appended as extra numbered rows on page 2.
 while (extras.length) {
 const ex = extras.shift()
 if (ex) page2Rows.push(ex)
 }

 return (
 <div ref={ref} className="dls-page">
 <style dangerouslySetInnerHTML={{ __html: deliveryPrintStyles }} />
 <DeliveryRegisterPage
 rows={page1Rows}
 startNo={1}
 hotelName={hotelName}
 deliveryDate={deliveryDate}
 receivedDate=""
 gatePass={gatePassNumber}
 sheetIndex={1}
 />
 <DeliveryRegisterPage
 rows={page2Rows}
 startNo={1}
 hotelName={hotelName}
 deliveryDate={deliveryDate}
 receivedDate=""
 gatePass={gatePassNumber}
 sheetIndex={2}
 />
 </div>
 )
 },
)
