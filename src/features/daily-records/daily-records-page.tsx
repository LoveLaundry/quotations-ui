import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileDown, Printer, RefreshCw } from 'lucide-react'
import { expensesApi, reportsApi } from '../management/api/management-api'
import { dailyRecordsApi } from './daily-records.service'
import {
  buildBalanceMatrix,
  buildExpenseBuckets,
  buildReceiptMatrix,
} from './daily-records-model'
import { generateDailyRecordsPdf } from './daily-records-pdf'
import type { DailyRecordsResponse, ShopDeliveryRow, VehicleLog, VehicleLogInput } from './types'
import { todayISO } from '../../lib/time'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  FormActions,
  FormGrid,
  Input,
  PageHeader,
  TableFrame,
  Textarea,
} from '../../components/ui'

const SHEET_W = 'w-full min-w-[720px]'

function money(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  return Number.isFinite(v) ? v.toLocaleString('en-LK', { maximumFractionDigits: 2 }) : ''
}

function qty(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  return Number.isFinite(v) && v !== 0 ? v.toLocaleString('en-LK', { maximumFractionDigits: 2 }) : ''
}

function Th({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={`whitespace-nowrap border border-neutral-400 bg-neutral-100 px-1.5 py-1 text-center font-semibold ${className}`}>
      {children}
    </th>
  )
}

function Td({ children, className = '', colSpan }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={`border border-neutral-300 px-1.5 py-1 text-center ${className}`}>
      {children}
    </td>
  )
}

function SheetHeader({ title, date }: { title: string; date: string }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-4">
      <div className="text-center">
        <div className="text-base font-bold tracking-tight">Love Laundry</div>
        <div className="text-[11px] text-neutral-600">Medagama, Panirendawa</div>
        <div className="text-[11px] text-neutral-600">Reg. No: 40-3064</div>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-base font-bold tracking-tight">{title}</div>
        <div className="whitespace-nowrap text-[11px]">Date: {date}</div>
      </div>
    </div>
  )
}

function Signatures() {
  return (
    <div className="mt-6 flex flex-wrap justify-between gap-x-8 gap-y-1 text-[11px]">
      <div className="whitespace-nowrap">Laundry Manager: ______________________________</div>
      <div className="whitespace-nowrap">Checked By: ______________________________</div>
    </div>
  )
}

function BalanceSheet({ data }: { data: DailyRecordsResponse }) {
  const { rows, locations } = useMemo(
    () => buildBalanceMatrix(data.linen_balance.groups),
    [data.linen_balance.groups]
  )
  const colTotals = useMemo(() => {
    const totals: Record<string, number> = {}
    for (const loc of locations) totals[loc] = rows.reduce((s, r) => s + (r.cells[loc] ?? 0), 0)
    return totals
  }, [rows, locations])
  return (
    <div className={`dr-page ${SHEET_W} mx-auto rounded-lg border border-neutral-400 bg-white p-4 text-black shadow-sm`}>
      <SheetHeader title="DAILY BALANCE RECORD" date={data.date} />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr>
              <Th className="text-left">ITEM</Th>
              {locations.map((l) => (
                <Th key={l} className="text-[8px]">{l}</Th>
              ))}
              <Th>TOTAL</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <Td className="text-left">{row.label}</Td>
                {locations.map((loc) => (
                  <Td key={loc}>{qty(row.cells[loc])}</Td>
                ))}
                <Td className="font-semibold">{qty(row.total)}</Td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <Td colSpan={locations.length + 2} className="py-4 text-neutral-500">
                  No linen recorded at client locations.
                </Td>
              </tr>
            )}
            <tr className="font-bold">
              <Td className="text-left">TOTAL</Td>
              {locations.map((loc) => (
                <Td key={loc}>{qty(colTotals[loc])}</Td>
              ))}
              <Td>{qty(rows.reduce((s, r) => s + r.total, 0))}</Td>
            </tr>
          </tbody>
        </table>
      </div>
      <Signatures />
    </div>
  )
}

function DeliveryCells({ row }: { row: ShopDeliveryRow }) {
  return (
    <>
      <Td className="max-w-[140px] truncate text-left" >{row.client_name ?? row.shop_code ?? ''}</Td>
      <Td className="whitespace-nowrap">{row.bill_number ?? ''}</Td>
      <Td>{qty(row.total_quantity)}</Td>
      <Td className="whitespace-nowrap">{money(row.grand_total)}</Td>
    </>
  )
}

function ShopDeliverySheet({ data }: { data: DailyRecordsResponse }) {
  const rows = data.shop_deliveries.rows
  const groups = 3
  const perGroup = Math.max(1, Math.ceil(rows.length / groups))
  const lines: (ShopDeliveryRow | undefined)[][] = []
  for (let r = 0; r < perGroup; r++) {
    const line: (ShopDeliveryRow | undefined)[] = []
    for (let g = 0; g < groups; g++) line.push(rows[g * perGroup + r])
    lines.push(line)
  }
  const headers = ['SHOP', 'BILL NO.', 'PKGS', 'AMOUNT (Rs.)']
  return (
    <div>
      <div className="mb-1 text-[11px] font-bold tracking-wide">SHOP DELIVERY RECORD</div>
      <div className="mb-2 text-[9px] text-neutral-600">One line per bill — shop, bill no, packages, amount</div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[9px]">
          <thead>
            <tr>
              {Array.from({ length: groups * 4 }).map((_, i) => (
                <Th key={i}>{headers[i % 4]}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={i}>
                {line.map((row, j) =>
                  row ? (
                    <DeliveryCells key={j} row={row} />
                  ) : (
                    <Td key={j} />
                  )
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                {Array.from({ length: groups * 4 }).map((_, i) => (
                  <Td key={i} />
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[10px]">
        <span className="whitespace-nowrap">
          Total Pkgs: <b className="tabular-nums">{qty(data.shop_deliveries.total_pkgs)}</b>
        </span>
        <span className="whitespace-nowrap">
          Total Amount (Rs.): <b className="tabular-nums">{money(data.shop_deliveries.total_amount)}</b>
        </span>
        <span className="text-neutral-600">{data.shop_deliveries.rows.length} bill(s) delivered</span>
      </div>
    </div>
  )
}

function VehicleSheet({ logs }: { logs: VehicleLog[] }) {
  const totals = useMemo(
    () => ({
      trips: logs.reduce((s, v) => s + (v.trips || 0), 0),
      km: logs.reduce((s, v) => s + (v.total_km || 0), 0),
      fuel: logs.reduce((s, v) => s + (v.fuel_liters || 0), 0),
      fuelAmt: logs.reduce((s, v) => s + (v.fuel_amount || 0), 0),
    }),
    [logs]
  )
  const headers = ['VEHICLE NO.', 'DRIVER', 'TRIPS', 'START KM', 'END KM', 'TOTAL KM', 'FUEL (Ltr)', 'FUEL AMOUNT (Rs.)', 'NOTE']
  return (
    <div className="mt-4">
      <div className="mb-1 text-[11px] font-bold tracking-wide">VEHICLE LOG</div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[9px]">
          <thead>
            <tr>
              {headers.map((h) => (
                <Th key={h}>{h}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {logs.map((v) => (
              <tr key={v.id}>
                <Td className="whitespace-nowrap text-left font-medium">{v.vehicle_no}</Td>
                <Td className="max-w-[110px] truncate text-left">{v.driver ?? ''}</Td>
                <Td>{v.trips}</Td>
                <Td className="whitespace-nowrap">{qty(v.start_km)}</Td>
                <Td className="whitespace-nowrap">{qty(v.end_km)}</Td>
                <Td className="whitespace-nowrap">{qty(v.total_km)}</Td>
                <Td className="whitespace-nowrap">{qty(v.fuel_liters)}</Td>
                <Td className="whitespace-nowrap">{money(v.fuel_amount)}</Td>
                <Td className="max-w-[140px] truncate text-left">{v.note ?? ''}</Td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                {headers.map((h) => (
                  <Td key={h} />
                ))}
              </tr>
            )}
            <tr className="font-bold">
              <Td className="text-left">TOTAL</Td>
              <Td />
              <Td>{totals.trips}</Td>
              <Td />
              <Td />
              <Td className="whitespace-nowrap">{qty(totals.km)}</Td>
              <Td className="whitespace-nowrap">{qty(totals.fuel)}</Td>
              <Td className="whitespace-nowrap">{money(totals.fuelAmt)}</Td>
              <Td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ReceiptsSheet({ data }: { data: DailyRecordsResponse }) {
  const { columns, rows, totals } = useMemo(() => buildReceiptMatrix(data.hotel_receipts.rows), [data.hotel_receipts.rows])
  return (
    <div className="mt-4">
      <div className="mb-1 text-[11px] font-bold tracking-wide">HOTELS — PIECES RECEIVED TODAY &amp; INCOME</div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[8px]">
          <thead>
            <tr>
              <Th className="text-left">HOTEL</Th>
              {columns.map((c) => (
                <Th key={c.key} className="text-[7px]">{c.label}</Th>
              ))}
              <Th>TOTAL PCS</Th>
              <Th>INCOME</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.client_name}>
                <Td className="max-w-[160px] truncate text-left">{r.client_name}</Td>
                {columns.map((c) => (
                  <Td key={c.key} className="whitespace-nowrap">{qty(r.cells[c.key])}</Td>
                ))}
                <Td className="whitespace-nowrap font-semibold">{qty(r.total_pcs)}</Td>
                <Td className="whitespace-nowrap">{money(r.income)}</Td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <Td colSpan={columns.length + 3} className="py-4 text-neutral-500">
                  No receiving records for this date.
                </Td>
              </tr>
            )}
            <tr className="font-bold">
              <Td className="text-left">TOTAL</Td>
              {columns.map((c) => (
                <Td key={c.key} className="whitespace-nowrap">{qty(totals[c.key])}</Td>
              ))}
              <Td className="whitespace-nowrap">{qty(data.hotel_receipts.total_pcs)}</Td>
              <Td className="whitespace-nowrap">{money(data.hotel_receipts.total_income)}</Td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

function MoneyRow({ label, value, bold, tone }: { label: string; value: number; bold?: boolean; tone?: 'profit' | 'loss' }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 text-[10px] ${bold ? 'font-bold' : ''}`}>
      <span className="min-w-0">{label}</span>
      <span className={`shrink-0 whitespace-nowrap tabular-nums ${tone === 'profit' ? 'text-emerald-700' : tone === 'loss' ? 'text-red-700' : ''}`}>
        {money(value)}
      </span>
    </div>
  )
}

function MoneySheet({
  data,
  mgmtDaily,
  expenses,
}: {
  data: DailyRecordsResponse
  mgmtDaily: any
  expenses: any[] | undefined
}) {
  const inc = data.income
  const exp = buildExpenseBuckets(expenses, mgmtDaily)
  const net = inc.total_income - exp.total
  return (
    <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
      <div>
        <div className="mb-1.5 text-[11px] font-bold tracking-wide">INCOME</div>
        <div className="space-y-0.5">
          <MoneyRow label="Hotels Income" value={inc.hotel_income} />
          <MoneyRow label="Shops Income" value={inc.shop_income} />
          <MoneyRow label="Other Income" value={inc.other_income} />
          <MoneyRow label="TOTAL INCOME" value={inc.total_income} bold />
        </div>
        <div className="mt-3 border-t border-neutral-300 pt-2">
          <MoneyRow label="Less: Total Expenses" value={exp.total} />
          <div className="mt-1 flex items-baseline justify-between gap-3">
            <span className="text-[11px] font-bold">NET {net >= 0 ? 'PROFIT' : 'LOSS'}</span>
            <span className={`shrink-0 whitespace-nowrap text-[11px] font-bold tabular-nums ${net >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
              {money(Math.abs(net))}
            </span>
          </div>
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-[11px] font-bold tracking-wide">EXPENSES</div>
        <div className="space-y-0.5">
          <MoneyRow label="Fuel" value={exp.fuel} />
          <MoneyRow label="Chemical" value={exp.chemical} />
          <MoneyRow label="Electricity" value={exp.electricity} />
          <MoneyRow label="Water" value={exp.water} />
          <MoneyRow label="Others" value={exp.others} />
          <MoneyRow label="TOTAL EXPENSES" value={exp.total} bold />
        </div>
      </div>
    </div>
  )
}

function DailyReportSheet({
  data,
  mgmtDaily,
  expenses,
}: {
  data: DailyRecordsResponse
  mgmtDaily: any
  expenses: any[] | undefined
}) {
  return (
    <div className={`dr-page ${SHEET_W} mx-auto mt-6 rounded-lg border border-neutral-400 bg-white p-4 text-black shadow-sm`}>
      <SheetHeader title="DAILY REPORT" date={data.date} />
      <ShopDeliverySheet data={data} />
      <VehicleSheet logs={data.vehicle_logs} />
      <ReceiptsSheet data={data} />
      <MoneySheet data={data} mgmtDaily={mgmtDaily} expenses={expenses} />
      <div className="mt-4">
        <div className="mb-1 text-[11px] font-bold tracking-wide">REMARKS / SPECIAL NOTES</div>
        <div className="min-h-[44px] whitespace-pre-wrap border-b border-neutral-400 pb-1 text-[10px]">
          {data.remarks || ' '}
        </div>
      </div>
      <Signatures />
    </div>
  )
}

// ── Vehicle log editor ────────────────────────────────────────────────────────
const EMPTY_LOG: VehicleLogInput = {
  log_date: '',
  vehicle_no: '',
  driver: '',
  trips: 0,
  start_km: null,
  end_km: null,
  fuel_liters: null,
  fuel_amount: null,
  note: '',
}

const LOG_FIELDS = [
  { key: 'vehicle_no', label: 'Vehicle No.', type: 'text' },
  { key: 'driver', label: 'Driver', type: 'text' },
  { key: 'trips', label: 'Trips', type: 'number' },
  { key: 'start_km', label: 'Start KM', type: 'number' },
  { key: 'end_km', label: 'End KM', type: 'number' },
  { key: 'fuel_liters', label: 'Fuel (L)', type: 'number' },
  { key: 'fuel_amount', label: 'Fuel (Rs.)', type: 'number' },
  { key: 'note', label: 'Note', type: 'text' },
] as const

function numOrNull(v: string): number | null {
  if (v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const inputCls = 'h-8 w-full px-2 text-[12px]'

export default function DailyRecordsPage() {
  const [date, setDate] = useState(() => todayISO())
  const [remarks, setRemarks] = useState('')
  const [remarksDirty, setRemarksDirty] = useState(false)
  const [newLog, setNewLog] = useState<VehicleLogInput>({ ...EMPTY_LOG, log_date: date })
  const queryClient = useQueryClient()

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['daily-records', date],
    queryFn: () => dailyRecordsApi.get(date),
  })

  const { data: mgmtDaily } = useQuery({
    queryKey: ['mgmt-daily-report', date],
    queryFn: () => reportsApi.daily(date).then((r: any) => r.data),
    enabled: Boolean(date),
  })

  const { data: expenseSummary } = useQuery({
    queryKey: ['mgmt-expense-summary', date],
    queryFn: () => expensesApi.summary({ start_date: date, end_date: date }).then((r: any) => r.data),
    enabled: Boolean(date),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['daily-records', date] })

  const saveRemarks = useMutation({
    mutationFn: () => dailyRecordsApi.saveRemarks(date, remarks),
    onSuccess: () => {
      setRemarksDirty(false)
      invalidate()
    },
  })

  const createLog = useMutation({
    mutationFn: () => dailyRecordsApi.createVehicleLog({ ...newLog, log_date: date }),
    onSuccess: () => {
      setNewLog({ ...EMPTY_LOG, log_date: date })
      invalidate()
    },
  })

  const deleteLog = useMutation({
    mutationFn: (id: string) => dailyRecordsApi.deleteVehicleLog(id),
    onSuccess: invalidate,
  })

  const [editingLog, setEditingLog] = useState<VehicleLog | null>(null)
  const [editForm, setEditForm] = useState<VehicleLogInput | null>(null)

  const startEdit = (log: VehicleLog) => {
    setEditingLog(log)
    setEditForm({
      log_date: log.log_date,
      vehicle_no: log.vehicle_no,
      driver: log.driver ?? '',
      trips: log.trips ?? 0,
      start_km: log.start_km ?? null,
      end_km: log.end_km ?? null,
      fuel_liters: log.fuel_liters ?? null,
      fuel_amount: log.fuel_amount ?? null,
      note: log.note ?? '',
    })
  }

  const updateLog = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: VehicleLogInput }) =>
      dailyRecordsApi.updateVehicleLog(id, payload),
    onSuccess: () => {
      setEditingLog(null)
      setEditForm(null)
      invalidate()
    },
  })

  const remarksText = remarksDirty ? remarks : data?.remarks ?? ''

  const printReport = () => {
    const style = document.createElement('style')
    style.textContent = `
@page { size: A3 portrait; margin: 10mm; }
@media print {
  body * { visibility: hidden; }
  #dr-print, #dr-print * { visibility: visible; }
  #dr-print { position: absolute; left: 0; top: 0; width: 100%; }
  .dr-page { width: 100% !important; min-width: 0 !important; margin: 0 !important; box-shadow: none !important; border: none !important; border-radius: 0 !important; page-break-after: always; }
  .dr-page:last-child { page-break-after: auto; }
}`
    document.head.appendChild(style)
    const cleanup = () => style.remove()
    window.addEventListener('afterprint', cleanup, { once: true })
    setTimeout(cleanup, 60000)
    window.print()
  }

  return (
    <div className="min-w-0 space-y-4">
      <PageHeader
        title="Daily Records"
        subtitle="Two-page A3 daily workbook — linen balance, deliveries, vehicle log, receipts and day totals."
        actions={
          <>
            <Input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value)
                setRemarksDirty(false)
                setEditingLog(null)
              }}
              aria-label="Report date"
              className="h-9 w-auto"
            />
            <Button variant="secondary" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw size={14} className={isFetching ? 'animate-spin' : undefined} aria-hidden />
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={printReport} disabled={!data}>
              <Printer size={14} aria-hidden />
              Print / Save PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => data && generateDailyRecordsPdf({ data, mgmtDaily, expenses: expenseSummary })}
              disabled={!data}
            >
              <FileDown size={14} aria-hidden />
              Download PDF
            </Button>
          </>
        }
      />

      {isLoading && <div className="text-sm text-[var(--text-muted)]">Loading daily records…</div>}
      {isError && (
        <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger-text)]">
          Could not load daily records. Check that bill-service and management services are reachable.
        </div>
      )}

      {data && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Vehicle Log</CardTitle>
              <span className="text-[11px] text-[var(--text-muted)]">{data.date}</span>
            </CardHeader>
            <CardContent flush>
              <TableFrame aria-label="Vehicle log for selected date">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-left text-[var(--text-muted)]">
                      <th className="px-3 py-2 font-semibold">Vehicle</th>
                      <th className="px-3 py-2 font-semibold">Driver</th>
                      <th className="px-3 py-2 text-right font-semibold">Trips</th>
                      <th className="px-3 py-2 text-right font-semibold">Start KM</th>
                      <th className="px-3 py-2 text-right font-semibold">End KM</th>
                      <th className="px-3 py-2 text-right font-semibold">Fuel (L)</th>
                      <th className="px-3 py-2 text-right font-semibold">Fuel (Rs.)</th>
                      <th className="px-3 py-2 font-semibold">Note</th>
                      <th className="px-3 py-2 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.vehicle_logs.map((v) =>
                      editingLog?.id === v.id && editForm ? (
                        <tr key={v.id} className="border-t border-[var(--border)]">
                          {LOG_FIELDS.map((f) => {
                            const isNum = f.type === 'number'
                            return (
                              <td key={f.key} className="px-2 py-1.5">
                                <Input
                                  type={f.type}
                                  value={editForm[f.key] == null ? '' : String(editForm[f.key])}
                                  onChange={(e) =>
                                    setEditForm({
                                      ...editForm,
                                      [f.key]: isNum ? numOrNull(e.target.value) : e.target.value,
                                    } as VehicleLogInput)
                                  }
                                  className={inputCls}
                                  aria-label={`Edit ${f.label}`}
                                />
                              </td>
                            )
                          })}
                          <td className="px-2 py-1.5">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                variant="primary"
                                size="xs"
                                onClick={() => updateLog.mutate({ id: v.id, payload: { ...editForm, log_date: date } })}
                                disabled={updateLog.isPending}
                              >
                                Save
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  setEditingLog(null)
                                  setEditForm(null)
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        <tr key={v.id} className="border-t border-[var(--border)] hover:bg-[var(--surface-hover)]">
                          <td className="px-3 py-2 font-medium whitespace-nowrap">{v.vehicle_no}</td>
                          <td className="max-w-[160px] truncate px-3 py-2">{v.driver ?? '—'}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{v.trips}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{qty(v.start_km)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{qty(v.end_km)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{qty(v.fuel_liters)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(v.fuel_amount)}</td>
                          <td className="max-w-[200px] truncate px-3 py-2 text-[var(--text-muted)]">{v.note ?? ''}</td>
                          <td className="px-3 py-2">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="xs" onClick={() => startEdit(v)}>
                                Edit
                              </Button>
                              <Button
                                variant="danger-ghost"
                                size="xs"
                                onClick={() => deleteLog.mutate(v.id)}
                                disabled={deleteLog.isPending}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    )}
                    {data.vehicle_logs.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-3 py-6 text-center text-[var(--text-muted)]">
                          No vehicle movements recorded for this date.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </TableFrame>

              <div className="border-t border-[var(--border)] p-4">
                <FormGrid cols={4}>
                  {LOG_FIELDS.map((f) => {
                    const isNum = f.type === 'number'
                    const value = newLog[f.key]
                    return (
                      <Field key={f.key} label={f.label}>
                        <Input
                          type={f.type}
                          value={value == null ? '' : String(value)}
                          onChange={(e) =>
                            setNewLog({
                              ...newLog,
                              [f.key]: isNum ? numOrNull(e.target.value) : e.target.value,
                            } as VehicleLogInput)
                          }
                        />
                      </Field>
                    )
                  })}
                </FormGrid>
                <FormActions className="mt-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => createLog.mutate()}
                    disabled={!newLog.vehicle_no.trim() || createLog.isPending}
                  >
                    Add Vehicle Log
                  </Button>
                </FormActions>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Remarks / Special Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={remarksText}
                onChange={(e) => {
                  setRemarks(e.target.value)
                  setRemarksDirty(true)
                }}
                rows={3}
                placeholder="Notes for this day…"
                aria-label="Remarks for this day"
              />
              <FormActions note={remarksDirty ? 'Unsaved changes' : undefined}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => saveRemarks.mutate()}
                  disabled={!remarksDirty || saveRemarks.isPending}
                >
                  {saveRemarks.isPending ? 'Saving…' : 'Save Remarks'}
                </Button>
              </FormActions>
            </CardContent>
          </Card>

          {/* A3 preview — the paper document, kept neutral so it reads as a
              printable sheet rather than app chrome. */}
          <div id="dr-print" className="space-y-6 overflow-x-auto pb-8">
            <BalanceSheet data={data} />
            <DailyReportSheet data={data} mgmtDaily={mgmtDaily} expenses={expenseSummary} />
          </div>
        </>
      )}
    </div>
  )
}
