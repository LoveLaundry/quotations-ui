import pdfMake from 'pdfmake/build/pdfmake'
import pdfFonts from 'pdfmake/build/vfs_fonts'
import type { DailyRecordsResponse, VehicleLog } from './types'
import {
  buildBalanceMatrix,
  buildReceiptMatrix,
  buildExpenseBuckets,
  type ExpenseSummaryRow,
  type MgmtDailySummary,
} from './daily-records-model'

installVfs()

function installVfs() {
  const pdf = pdfMake as unknown as { vfs?: Record<string, string> }
  const mod = pdfFonts as unknown as {
    pdfMake?: { vfs?: Record<string, string> }
    vfs?: Record<string, string>
  }
  const vfs = mod.pdfMake?.vfs ?? mod.vfs
  if (vfs) pdf.vfs = vfs
}

const INK = '#111111'
const LINE = '#999999'
const FAINT = '#666666'

function fmtMoney(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  if (!Number.isFinite(v)) return ''
  return v.toLocaleString('en-LK', { maximumFractionDigits: 2 })
}

function fmtQty(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  if (!Number.isFinite(v) || v === 0) return ''
  return v.toLocaleString('en-LK', { maximumFractionDigits: 2 })
}

function cell(text: string | number, opts: { bold?: boolean; align?: 'left' | 'center' | 'right'; size?: number } = {}) {
  return {
    text: String(text ?? ''),
    bold: opts.bold,
    alignment: opts.align ?? 'center',
    fontSize: opts.size ?? 6.5,
    color: INK,
    margin: [2, 1.5, 2, 1.5] as [number, number, number, number],
  }
}

function table(columns: Array<number | string>, rows: any[][], headerRow?: any[]): any {
  const body: any[][] = []
  if (headerRow) body.push(headerRow)
  body.push(...rows)
  return {
    table: { headerRows: headerRow ? 1 : 0, widths: columns, body },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => LINE,
      vLineColor: () => LINE,
      paddingLeft: () => 2,
      paddingRight: () => 2,
      paddingTop: () => 1,
      paddingBottom: () => 1,
    },
    fontSize: 6.5,
  }
}

function reportHeader(title: string, date: string) {
  return {
    columns: [
      {
        width: '*',
        stack: [
          { text: 'Love Laundry', bold: true, fontSize: 13, color: INK, alignment: 'center' },
          { text: 'Medagama, Panirendawa', fontSize: 8, color: FAINT, alignment: 'center' },
          { text: 'Reg. No: 40-3064', fontSize: 8, color: FAINT, alignment: 'center' },
        ],
      },
      {
        width: 'auto',
        stack: [
          { text: title, bold: true, fontSize: 14, color: INK, alignment: 'right' },
          { text: `Date: ${date}`, fontSize: 9, color: INK, alignment: 'right' },
        ],
        margin: [0, 4, 0, 0],
      },
    ],
    margin: [0, 0, 0, 8],
  }
}

function signatureRow() {
  return {
    columns: [
      { width: '*', text: 'Laundry Manager: ______________________________', fontSize: 8, color: INK, margin: [0, 14, 0, 0] },
      { width: '*', text: 'Checked By: ______________________________', fontSize: 8, color: INK, margin: [0, 14, 0, 0] },
    ],
  }
}

// ── Page 1: Daily Balance Record ─────────────────────────────────────────────
function balancePage(data: DailyRecordsResponse) {
  const { rows, locations } = buildBalanceMatrix(data.linen_balance.groups)
  const widths = ['*', ...locations.map(() => 'auto'), 'auto']
  const body = rows.map((row) => [
    cell(row.label, { align: 'left', size: 6 }),
    ...locations.map((loc) => cell(fmtQty(row.cells[loc]), { size: 6 })),
    cell(fmtQty(row.total), { bold: true, size: 6 }),
  ])
  // Totals row
  const totals = locations.map((loc) =>
    rows.reduce((s, r) => s + (r.cells[loc] ?? 0), 0)
  )
  body.push([
    cell('TOTAL', { bold: true, align: 'left' }),
    ...totals.map((t) => cell(fmtQty(t), { bold: true })),
    cell(fmtQty(rows.reduce((s, r) => s + r.total, 0)), { bold: true }),
  ])

  return {
    stack: [
      reportHeader('DAILY BALANCE RECORD', data.date),
      table(widths, body, [
        cell('ITEM', { bold: true, align: 'left' }),
        ...locations.map((l) => cell(l, { bold: true, size: 5.5 })),
        cell('TOTAL', { bold: true }),
      ]),
      { text: '', fontSize: 4, margin: [0, 6, 0, 0] },
      signatureRow(),
    ],
  }
}

// ── Page 2 helpers ────────────────────────────────────────────────────────────
function shopDeliverySection(data: DailyRecordsResponse) {
  const rows = data.shop_deliveries.rows
  // Three (SHOP, BILL NO, PKGS, AMOUNT) groups per visual row, row-major.
  const groups = 3
  const perGroup = Math.ceil(rows.length / groups) || 1
  const body: any[][] = []
  const header = (): any[] =>
    Array.from({ length: groups }, () => [
      cell('SHOP', { bold: true, size: 5.5 }),
      cell('BILL NO.', { bold: true, size: 5.5 }),
      cell('PKGS', { bold: true, size: 5.5 }),
      cell('AMOUNT (Rs.)', { bold: true, size: 5.5 }),
    ]).flat()

  const widths = Array.from({ length: groups }, () => ['*', 'auto', 'auto', 'auto']).flat()

  for (let r = 0; r < perGroup; r++) {
    const line: any[] = []
    for (let g = 0; g < groups; g++) {
      const row = rows[g * perGroup + r]
      if (row) {
        line.push(
          cell(row.client_name ?? row.shop_code ?? '', { align: 'left', size: 6 }),
          cell(row.bill_number ?? '', { size: 6 }),
          cell(fmtQty(row.total_quantity), { size: 6 }),
          cell(fmtMoney(row.grand_total), { size: 6 }),
        )
      } else {
        line.push(cell(''), cell(''), cell(''), cell(''))
      }
    }
    body.push(line)
  }
  if (rows.length === 0) body.push(Array(12).fill(cell('')))

  const byShop = new Map<string, { pkgs: number; amount: number }>()
  for (const r of rows) {
    const key = (r.client_name ?? r.shop_code ?? 'Unknown').toString()
    const cur = byShop.get(key) ?? { pkgs: 0, amount: 0 }
    cur.pkgs += r.total_quantity
    cur.amount += r.grand_total
    byShop.set(key, cur)
  }
  const totalRow: any[] = [cell('Total Pkgs', { bold: true, align: 'left' }), cell(fmtQty(data.shop_deliveries.total_pkgs), { bold: true })]
  const amountRow: any[] = [cell('Total Amount (Rs.)', { bold: true, align: 'left' }), cell(fmtMoney(data.shop_deliveries.total_amount), { bold: true })]

  return {
    stack: [
      { text: 'SHOP DELIVERY RECORD', bold: true, fontSize: 9, color: INK, margin: [0, 4, 0, 2] },
      { text: 'one line per bill - shop, bill no, packages, amount', fontSize: 6.5, color: FAINT, margin: [0, 0, 0, 3] },
      table(widths, body, header()),
      { columns: [totalRow, amountRow], columnGap: 12, margin: [0, 3, 0, 0] },
      { text: `Note: ${byShop.size} shop(s) · ${rows.length} bill(s)`, fontSize: 7, color: FAINT, margin: [0, 2, 0, 6] },
    ],
  }
}

function vehicleSection(logs: VehicleLog[]) {
  const body = logs.map((v) => [
    cell(v.vehicle_no, { align: 'left', size: 6 }),
    cell(v.driver ?? '', { align: 'left', size: 6 }),
    cell(String(v.trips ?? ''), { size: 6 }),
    cell(fmtQty(v.start_km), { size: 6 }),
    cell(fmtQty(v.end_km), { size: 6 }),
    cell(fmtQty(v.total_km), { size: 6 }),
    cell(fmtQty(v.fuel_liters), { size: 6 }),
    cell(fmtMoney(v.fuel_amount), { size: 6 }),
    cell(v.note ?? '', { align: 'left', size: 6 }),
  ])
  if (logs.length === 0) body.push(Array(9).fill(cell('')))
  const totals = [
    cell('TOTAL', { bold: true, align: 'left' }),
    cell(''),
    cell(String(logs.reduce((s, v) => s + (v.trips || 0), 0)), { bold: true }),
    cell(''), cell(''),
    cell(fmtQty(logs.reduce((s, v) => s + (v.total_km || 0), 0)), { bold: true }),
    cell(fmtQty(logs.reduce((s, v) => s + (v.fuel_liters || 0), 0)), { bold: true }),
    cell(fmtMoney(logs.reduce((s, v) => s + (v.fuel_amount || 0), 0)), { bold: true }),
    cell(''),
  ]
  return {
    stack: [
      { text: 'VEHICLE LOG', bold: true, fontSize: 9, color: INK, margin: [0, 6, 0, 2] },
      table(
        ['*', '*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', '*'],
        [...body, totals],
        [
          cell('VEHICLE NO.', { bold: true, size: 5.5 }),
          cell('DRIVER', { bold: true, size: 5.5 }),
          cell('TRIPS', { bold: true, size: 5.5 }),
          cell('START KM', { bold: true, size: 5.5 }),
          cell('END KM', { bold: true, size: 5.5 }),
          cell('TOTAL KM', { bold: true, size: 5.5 }),
          cell('FUEL (Ltr)', { bold: true, size: 5.5 }),
          cell('FUEL AMOUNT (Rs.)', { bold: true, size: 5.5 }),
          cell('NOTE', { bold: true, align: 'left', size: 5.5 }),
        ]
      ),
    ],
  }
}

function hotelReceiptsSection(data: DailyRecordsResponse) {
  const { columns, rows, totals } = buildReceiptMatrix(data.hotel_receipts.rows)
  const widths = ['*', ...columns.map(() => 'auto'), 'auto', 'auto']
  const body = rows.map((r) => [
    cell(r.client_name, { align: 'left', size: 6 }),
    ...columns.map((c) => cell(fmtQty(r.cells[c.key]), { size: 6 })),
    cell(fmtQty(r.total_pcs), { bold: true, size: 6 }),
    cell(fmtMoney(r.income), { size: 6 }),
  ])
  if (rows.length === 0) body.push([...Array(columns.length + 3)].map(() => cell('')))
  body.push([
    cell('TOTAL', { bold: true, align: 'left' }),
    ...columns.map((c) => cell(fmtQty(totals[c.key]), { bold: true, size: 6 })),
    cell(fmtQty(data.hotel_receipts.total_pcs), { bold: true, size: 6 }),
    cell(fmtMoney(data.hotel_receipts.total_income), { bold: true, size: 6 }),
  ])
  return {
    stack: [
      { text: 'HOTELS - PIECES RECEIVED TODAY & INCOME', bold: true, fontSize: 9, color: INK, margin: [0, 6, 0, 2] },
      table(
        widths,
        body,
        [
          cell('HOTEL', { bold: true, align: 'left', size: 5.5 }),
          ...columns.map((c) => cell(c.label, { bold: true, size: 5 })),
          cell('TOTAL PCS', { bold: true, size: 5 }),
          cell('INCOME', { bold: true, size: 5 }),
        ]
      ),
    ],
  }
}

function moneySection(data: DailyRecordsResponse, mgmtDaily: MgmtDailySummary | undefined, expenses: ExpenseSummaryRow[] | undefined) {
  const inc = data.income
  const exp = buildExpenseBuckets(expenses, mgmtDaily)
  const net = inc.total_income - exp.total
  const left = {
    stack: [
      { text: 'INCOME', bold: true, fontSize: 9, color: INK, margin: [0, 0, 0, 2] },
      line('Hotels Income', inc.hotel_income),
      line('Shops Income', inc.shop_income),
      line('Other Income', inc.other_income),
      line('TOTAL INCOME', inc.total_income, true),
      { text: 'Less: Total Expenses', fontSize: 7.5, color: INK, margin: [0, 4, 0, 0] },
      {
        columns: [
          { width: '*', text: `NET ${net >= 0 ? 'PROFIT' : 'LOSS'}`, bold: true, fontSize: 9, color: INK },
          { width: 'auto', text: fmtMoney(Math.abs(net)), bold: true, fontSize: 9, color: net >= 0 ? '#047857' : '#b91c1c', alignment: 'right' },
        ],
        margin: [0, 2, 0, 0],
      },
    ],
  }
  const right = {
    stack: [
      { text: 'EXPENSES', bold: true, fontSize: 9, color: INK, margin: [0, 0, 0, 2] },
      line('Fuel', exp.fuel),
      line('Chemical', exp.chemical),
      line('Electricity', exp.electricity),
      line('Water', exp.water),
      line('Others', exp.others),
      line('TOTAL EXPENSES', exp.total, true),
    ],
  }
  return {
    columns: [left, { width: 12, text: '' }, right],
    margin: [0, 6, 0, 0],
  }
}

function line(label: string, value: number, bold = false) {
  return {
    columns: [
      { width: '*', text: label, fontSize: 8, color: INK, bold },
      { width: 'auto', text: fmtMoney(value), fontSize: 8, color: INK, bold, alignment: 'right' as const },
    ],
    margin: [0, 1, 0, 1] as [number, number, number, number],
  }
}

function remarksSection(data: DailyRecordsResponse) {
  return {
    stack: [
      { text: 'REMARKS / SPECIAL NOTES', bold: true, fontSize: 9, color: INK, margin: [0, 8, 0, 2] },
      {
        canvas: [
          { type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5, lineColor: LINE },
        ],
        margin: [0, 0, 0, 4],
      },
      { text: data.remarks || ' ', fontSize: 8, color: INK, minHeight: 18 },
      signatureRow(),
    ],
  }
}

export interface DailyRecordsPdfInput {
  data: DailyRecordsResponse
  mgmtDaily?: MgmtDailySummary
  expenses?: ExpenseSummaryRow[]
}

export function generateDailyRecordsPdf({ data, mgmtDaily, expenses }: DailyRecordsPdfInput): void {
  const docDefinition = {
    pageSize: 'A3',
    pageOrientation: 'portrait',
    pageMargins: [28, 26, 28, 26],
    defaultStyle: { font: 'Roboto', fontSize: 7, color: INK },
    content: [
      balancePage(data),
      {
        stack: [
          reportHeader('DAILY REPORT', data.date),
          shopDeliverySection(data),
          vehicleSection(data.vehicle_logs),
          hotelReceiptsSection(data),
          moneySection(data, mgmtDaily, expenses),
          remarksSection(data),
        ],
        pageBreak: 'before',
      },
    ],
  }
  pdfMake.createPdf(docDefinition as any).download(`daily-records-${data.date}.pdf`)
}
