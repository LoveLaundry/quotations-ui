import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useDataGrid } from '../../../hooks/use-data-grid'
import { transactionsApi, customersApi, itemsApi } from '../api/management-api'
import { toast } from 'sonner'
import { Plus, Copy, Trash2, Save, ArrowDown } from 'lucide-react'
import { todayISO } from '../../../lib/time'
import { invalidateResource } from '../../../cache/invalidation'
import { Button, PageHeader, TableFrame } from '../../../components/ui'

const LIST_LIMIT = 500

interface Row {
 id: string
 date: string
 customer_id: string
 invoice_number: string
 item_id: string
 qty_received: number
 qty_washed: number
 qty_delivered: number
 qty_rejected: number
 qty_damaged: number
 rate: number
 cost: number
 notes: string
}

function newRow(): Row {
 return {
 id: crypto.randomUUID().slice(0, 8),
 date: todayISO(),
 customer_id: '',
 invoice_number: '',
 item_id: '',
 qty_received: 0,
 qty_washed: 0,
 qty_delivered: 0,
 qty_rejected: 0,
 qty_damaged: 0,
 rate: 0,
 cost: 0,
 notes: '',
 }
}

export default function HistoricalEntry() {
 const qc = useQueryClient()
 const [rows, setRows] = useState<Row[]>([newRow()])

 const { data: customersData = { items: [] } } = useQuery({
 queryKey: ['mgmt-customers-list'],
 queryFn: () => customersApi.list('', LIST_LIMIT, 0).then(r => r.data),
 })

 const customers = customersData.items

 const { data: itemsEnvelope = { items: [] } } = useQuery({
 queryKey: ['mgmt-items-list'],
 queryFn: () => itemsApi.list({ limit: LIST_LIMIT, offset: 0 }).then(r => r.data),
 })

 const itemsData = itemsEnvelope.items

 const bulkMut = useMutation({
 mutationFn: (txns: any[]) => transactionsApi.bulkCreate({ transactions: txns }),
 onSuccess: () => {
 toast.success('Records saved successfully')
 invalidateResource(qc, 'transactions')
 setRows([newRow()])
 },
 onError: (e: any) => toast.error(e.response?.data?.detail || 'Save failed'),
 })

 const updateRow = useCallback((idx: number, field: keyof Row, value: any) => {
 setRows(prev => {
 const next = [...prev]
 next[idx] = { ...next[idx], [field]: value }
 if (field === 'item_id') {
 const item = itemsData.find((i: any) => i.id === value)
 if (item) next[idx].rate = item.default_rate
 }
 return next
 })
 }, [itemsData])

 const addRow = useCallback(() => setRows(prev => [...prev, newRow()]), [])

 const grid = useDataGrid({ columns: 12, rows: rows.length, onAppendRow: addRow })

 const copyRow = useCallback((idx: number) => {
 setRows(prev => {
 const copy = { ...prev[idx], id: crypto.randomUUID().slice(0, 8) }
 const next = [...prev]
 next.splice(idx + 1, 0, copy)
 return next
 })
 }, [])

 const removeRow = useCallback((idx: number) => {
 setRows(prev => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev)
 }, [])

 const duplicatePrevDay = useCallback(() => {
 if (rows.length === 0) return
 const last = rows[rows.length - 1]
 const today = todayISO()
 const copy = { ...last, id: crypto.randomUUID().slice(0, 8), date: today }
 setRows(prev => [...prev, copy])
 }, [rows])

 const handlePaste = useCallback((e: React.ClipboardEvent, rowIdx: number) => {
 const text = e.clipboardData.getData('text')
 if (!text.includes('\t') && !text.includes('\n')) return
 e.preventDefault()
 const lines = text.split('\n').filter(l => l.trim())
 const newRows: Row[] = []
 for (const line of lines) {
 const cols = line.split('\t')
 if (cols.length < 2) continue
 const r = newRow()
 r.date = cols[0] || r.date
 r.invoice_number = cols[1] || ''
 r.item_id = cols[2] || ''
 r.qty_received = parseFloat(cols[3]) || 0
 r.qty_washed = parseFloat(cols[4]) || r.qty_received
 r.qty_delivered = parseFloat(cols[5]) || 0
 r.qty_rejected = parseFloat(cols[6]) || 0
 r.qty_damaged = parseFloat(cols[7]) || 0
 r.rate = parseFloat(cols[8]) || 0
 r.cost = parseFloat(cols[9]) || 0
 r.notes = cols[10] || ''
 newRows.push(r)
 }
 if (newRows.length > 0) {
 setRows(prev => {
 const next = [...prev]
 next.splice(rowIdx, 1, ...newRows)
 return next
 })
 }
 }, [])

 const handleSave = () => {
 const validRows = rows.filter(r => r.customer_id && r.item_id && (r.qty_received > 0 || r.qty_washed > 0))
 if (validRows.length === 0) {
 toast.error('No valid rows to save')
 return
 }
 const txns = validRows.map(r => ({
 transaction_date: r.date,
 customer_id: r.customer_id,
 invoice_number: r.invoice_number,
 notes: r.notes,
 items: [{
 item_id: r.item_id,
 quantity_received: r.qty_received,
 quantity_washed: r.qty_washed || r.qty_received,
 quantity_delivered: r.qty_delivered,
 quantity_rejected: r.qty_rejected,
 quantity_damaged: r.qty_damaged,
 rate: r.rate,
 cost: r.cost,
 notes: r.notes,
 }],
 }))
 bulkMut.mutate(txns)
 }

 const customerOpts = customers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)
 const itemOpts = itemsData.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)

 const totalAmt = rows.reduce((s, r) => s + (r.qty_washed || r.qty_received) * r.rate, 0)
 const totalCost = rows.reduce((s, r) => s + (r.qty_washed || r.qty_received) * r.cost, 0)
 const profit = totalAmt - totalCost
 const currency = (value: number) => `LKR ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

 return (
 <div className="min-w-0 space-y-4">
 <PageHeader
 title="Historical Data Entry"
 subtitle="Paste or enter historical transactions in the compact ledger below."
 actions={
 <>
 <Button onClick={() => copyRow(Math.max(0, grid.active?.row ?? 0))} variant="secondary" size="sm">
 <Copy size={14} /> Copy Row
 </Button>
 <Button onClick={duplicatePrevDay} variant="secondary" size="sm">
 <ArrowDown size={14} /> Duplicate Prev
 </Button>
 <Button onClick={addRow} variant="secondary" size="sm">
 <Plus size={14} /> Add Row
 </Button>
 <Button onClick={handleSave} variant="danger" size="sm" loading={bulkMut.isPending}>
 <Save size={14} /> Save All ({rows.length} rows)
 </Button>
 </>
 }
 />

 <section className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Historical entry totals">
 {[
  ['Rows', `${rows.length}`, 'Entries'],
  ['Total amount', currency(totalAmt), 'Sales value'],
  ['Total cost', currency(totalCost), 'Entry cost'],
  ['Profit', currency(profit), profit >= 0 ? 'Net positive' : 'Net negative'],
 ].map(([label, value, meta]) => (
  <div key={label} className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
   <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">{label}</p>
   <p className="mt-1 truncate text-[14px] font-semibold tabular-nums text-[var(--text-primary)]" title={value}>{value}</p>
   <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">{meta}</p>
  </div>
 ))}
 </section>

 <div className="flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 text-[12.5px] leading-5 text-[var(--text-muted)]">
 <span className="mr-1 font-medium text-[var(--text-secondary)]">Keyboard:</span>
 <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px]">Tab</kbd>/<kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px]">Enter</kbd>
 <span>move</span>
 <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px]">↑</kbd>/<kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px]">↓</kbd>
 <span>change row</span>
 <span className="hidden sm:inline">•</span>
 <span>Paste Excel with</span>
 <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px]">Ctrl+V</kbd>
 </div>

 <TableFrame className="max-h-[min(62dvh,620px)] min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Historical transaction ledger">
 <table className="ledger min-w-[1180px] text-sm" onKeyDown={grid.handleKeyDown}>
 <thead className="sticky top-0 bg-[var(--surface-2)]">
 <tr>
 <th className="px-2 py-2 text-left w-8">#</th>
 <th className="px-2 py-2 text-left min-w-[120px]">Date</th>
 <th className="px-2 py-2 text-left min-w-[150px]">Customer</th>
 <th className="px-2 py-2 text-left min-w-[100px]">Invoice</th>
 <th className="px-2 py-2 text-left min-w-[140px]">Item</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Recv</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Washed</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Deliv</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Rej</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Dmg</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Rate</th>
 <th className="px-2 py-2 text-right min-w-[70px]">Cost</th>
 <th className="px-2 py-2 text-right min-w-[90px]">Total</th>
 <th className="px-2 py-2 text-left min-w-[100px]">Notes</th>
 <th className="px-2 py-2 w-8"></th>
 </tr>
 </thead>
 <tbody>
 {rows.map((row, ri) => (
 <tr key={row.id} className={`border-t ${grid.active?.row === ri ? 'bg-[var(--brand-soft)]' : 'hover:bg-[var(--surface-hover)]'}`}>
 <td className="px-2 py-1 text-[var(--text-faint)] text-xs">{ri + 1}</td>
 <td className="px-1 py-0.5">
 <input type="date" value={row.date} onChange={e => updateRow(ri, 'date', e.target.value)}
 ref={grid.registerCell(ri, 0)}
 aria-label={`Row ${ri + 1} date`}
 className="w-full rounded border-0 bg-transparent px-2 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" />
 </td>
 <td className="px-1 py-0.5">
 <select value={row.customer_id} onChange={e => updateRow(ri, 'customer_id', e.target.value)}
 ref={grid.registerCell(ri, 1)}
 aria-label={`Row ${ri + 1} customer`}
 className="w-full rounded border-0 bg-transparent px-2 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
 <option value="">Select...</option>
 {customerOpts}
 </select>
 </td>
 <td className="px-1 py-0.5">
 <input value={row.invoice_number} onChange={e => updateRow(ri, 'invoice_number', e.target.value)}
 ref={grid.registerCell(ri, 2)}
 aria-label={`Row ${ri + 1} invoice number`}
 className="w-full rounded border-0 bg-transparent px-2 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" placeholder="INV-" />
 </td>
 <td className="px-1 py-0.5">
 <select value={row.item_id} onChange={e => updateRow(ri, 'item_id', e.target.value)}
 ref={grid.registerCell(ri, 3)}
 aria-label={`Row ${ri + 1} item`}
 className="w-full rounded border-0 bg-transparent px-2 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
 <option value="">Select...</option>
 {itemOpts}
 </select>
 </td>
 {(['qty_received', 'qty_washed', 'qty_delivered', 'qty_rejected', 'qty_damaged', 'rate', 'cost'] as const).map((field, ci) => (
 <td key={field} className="px-1 py-0.5">
 <input type="number" value={row[field]} onChange={e => updateRow(ri, field, parseFloat(e.target.value) || 0)}
 ref={grid.registerCell(ri, ci + 4)}
 onPaste={e => handlePaste(e, ri)}
 aria-label={`Row ${ri + 1} ${field.replace('qty_', 'quantity ').replaceAll('_', ' ')}`}
 className="w-full rounded border-0 bg-transparent px-2 py-1.5 text-sm text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" min={0} step={field === 'rate' || field === 'cost' ? 0.01 : 1} />
 </td>
 ))}
 <td className="px-2 py-1.5 text-right text-sm font-semibold tabular-nums text-[var(--text-primary)]">
 {((row.qty_washed || row.qty_received) * row.rate).toFixed(2)}
 </td>
 <td className="px-1 py-0.5">
 <input value={row.notes} onChange={e => updateRow(ri, 'notes', e.target.value)}
 ref={grid.registerCell(ri, 11)}
 aria-label={`Row ${ri + 1} notes`}
 className="w-full rounded border-0 bg-transparent px-2 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" placeholder="Notes" />
 </td>
 <td className="px-1 py-0.5">
 <Button onClick={() => removeRow(ri)} variant="danger-ghost" size="icon-sm" aria-label={`Remove row ${ri + 1}`} title="Remove row">
 <Trash2 size={14} />
 </Button>
 </td>
 </tr>
 ))}
 </tbody>
 <tfoot className="bg-[var(--surface-2)] font-semibold border-t-2">
 <tr>
 <td colSpan={12} className="px-2 py-2 text-right">Total amount</td>
 <td className="px-2 py-2 text-right tabular-nums">{totalAmt.toFixed(2)}</td>
 <td colSpan={2}></td>
 </tr>
 </tfoot>
 </table>
 </TableFrame>

 </div>
 )
}
