import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { expensesApi, reportsApi } from '../management/api/management-api'
import { dailyRecordsApi } from './daily-records.service'
import {
  buildBalanceMatrix,
  buildExpenseBuckets,
  buildReceiptMatrix,
} from './daily-records-model'
import { generateDailyRecordsPdf } from './daily-records-pdf'
import type { DailyRecordsResponse, VehicleLog, VehicleLogInput } from './types'
import { todayISO } from '../../lib/time'

const PAGE_W = 'min-w-[760px] w-full'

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
    <th className={`border border-neutral-400 bg-neutral-100 px-1 py-0.5 text-center font-semibold ${className}`}>
      {children}
    </th>
  )
}

function Td({ children, className = '', colSpan }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={`border border-neutral-300 px-1 py-0.5 text-center ${className}`}>
      {children}
    </td>
  )
}

function SheetHeader({ title, date }: { title: string; date: string }) {
  return (
    <div className="mb-2 flex items-start justify-between">
      <div className="text-center">
        <div className="text-base font-bold">Love Laundry</div>
        <div className="text-[11px] text-neutral-600">Medagama, Panirendawa</div>
        <div className="text-[11px] text-neutral-600">Reg. No: 40-3064</div>
      </div>
      <div className="text-right">
        <div className="text-base font-bold">{title}</div>
        <div className="text-[11px]">Date: {date}</div>
      </div>
    </div>
  )
}

function Signatures() {
  return (
    <div className="mt-6 flex justify-between text-[11px]">
      <div>Laundry Manager: ______________________________</div>
      <div>Checked By: ______________________________</div>
    </div>
  )
}

function BalanceSheet({ data }: { data: DailyRecordsResponse }) {
  const { rows, locations } = useMemo(
    () => buildBalanceMatrix(data.linen_balance.groups),
    [data.linen_balance.groups]
  )
  return (
    <div className={`dr-page ${PAGE_W} mx-auto border border-neutral-400 bg-white p-4 text-black shadow-sm`}>
      <SheetHeader title="DAILY BALANCE RECORD" date={data.date} />
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <Th className="text-left">ITEM</Th>
            {locations.map((l) => (
              <Th key={l} className="whitespace-nowrap text-[8px]">{l}</Th>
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
              <Td colSpan={locations.length + 2} className="py-3 text-neutral-500">
                No linen recorded at client locations.
              </Td>
            </tr>
          )}
          <tr className="font-bold">
            <Td className="text-left">TOTAL</Td>
            {locations.map((loc) => (
              <Td key={loc}>{qty(rows.reduce((s, r) => s + (r.cells[loc] ?? 0), 0))}</Td>
            ))}
            <Td>{qty(rows.reduce((s, r) => s + r.total, 0))}</Td>
          </tr>
        </tbody>
      </table>
      <Signatures />
    </div>
  )
}

function ShopDeliverySheet({ data }: { data: DailyRecordsResponse }) {
  const rows = data.shop_deliveries.rows
  const groups = 3
  const perGroup = Math.max(1, Math.ceil(rows.length / groups))
  const lines: (typeof rows[number] | undefined)[][] = []
  for (let r = 0; r < perGroup; r++) {
    const line: (typeof rows[number] | undefined)[] = []
    for (let g = 0; g < groups; g++) line.push(rows[g * perGroup + r])
    lines.push(line)
  }
  return (
    <div>
      <div className="mb-1 text-[11px] font-bold">SHOP DELIVERY RECORD</div>
      <div className="mb-1 text-[9px] text-neutral-600">one line per bill - shop, bill no, packages, amount</div>
      <table className="w-full border-collapse text-[9px]">
        <thead>
          <tr>
            {Array.from({ length: groups * 4 }).map((_, i) => (
              <Th key={i}>{['SHOP', 'BILL NO.', 'PKGS', 'AMOUNT (Rs.)'][i % 4]}</Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr key={i}>
              {line.map((row, j) =>
                row ? (
                  <FragmentCells key={j} row={row} />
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
      <div className="mt-1 flex gap-6 text-[10px]">
        <span>
          Total Pkgs: <b>{qty(data.shop_deliveries.total_pkgs)}</b>
        </span>
        <span>
          Total Amount (Rs.): <b>{money(data.shop_deliveries.total_amount)}</b>
        </span>
        <span className="text-neutral-600">Note: {data.shop_deliveries.rows.length} bill(s)</span>
      </div>
    </div>
  )
}

function FragmentCells({ row }: { row: import('./types').ShopDeliveryRow }) {
  return (
    <>
      <Td className="text-left">{row.client_name ?? row.shop_code ?? ''}</Td>
      <Td>{row.bill_number ?? ''}</Td>
      <Td>{qty(row.total_quantity)}</Td>
      <Td>{money(row.grand_total)}</Td>
    </>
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
  return (
    <div className="mt-3">
      <div className="mb-1 text-[11px] font-bold">VEHICLE LOG</div>
      <table className="w-full border-collapse text-[9px]">
        <thead>
          <tr>
            {['VEHICLE NO.', 'DRIVER', 'TRIPS', 'START KM', 'END KM', 'TOTAL KM', 'FUEL (Ltr)', 'FUEL AMOUNT (Rs.)', 'NOTE'].map((h) => (
              <Th key={h}>{h}</Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {logs.map((v) => (
            <tr key={v.id}>
              <Td className="text-left">{v.vehicle_no}</Td>
              <Td className="text-left">{v.driver ?? ''}</Td>
              <Td>{v.trips}</Td>
              <Td>{qty(v.start_km)}</Td>
              <Td>{qty(v.end_km)}</Td>
              <Td>{qty(v.total_km)}</Td>
              <Td>{qty(v.fuel_liters)}</Td>
              <Td>{money(v.fuel_amount)}</Td>
              <Td className="text-left">{v.note ?? ''}</Td>
            </tr>
          ))}
          {logs.length === 0 && (
            <tr>
              {Array.from({ length: 9 }).map((_, i) => (
                <Td key={i} />
              ))}
            </tr>
          )}
          <tr className="font-bold">
            <Td className="text-left">TOTAL</Td>
            <Td />
            <Td>{totals.trips}</Td>
            <Td />
            <Td />
            <Td>{qty(totals.km)}</Td>
            <Td>{qty(totals.fuel)}</Td>
            <Td>{money(totals.fuelAmt)}</Td>
            <Td />
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function ReceiptsSheet({ data }: { data: DailyRecordsResponse }) {
  const { columns, rows, totals } = useMemo(() => buildReceiptMatrix(data.hotel_receipts.rows), [data.hotel_receipts.rows])
  return (
    <div className="mt-3">
      <div className="mb-1 text-[11px] font-bold">HOTELS - PIECES RECEIVED TODAY &amp; INCOME</div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[8px]">
          <thead>
            <tr>
              <Th className="text-left">HOTEL</Th>
              {columns.map((c) => (
                <Th key={c.key} className="whitespace-nowrap text-[7px]">{c.label}</Th>
              ))}
              <Th>TOTAL PCS</Th>
              <Th>INCOME</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.client_name}>
                <Td className="text-left">{r.client_name}</Td>
                {columns.map((c) => (
                  <Td key={c.key}>{qty(r.cells[c.key])}</Td>
                ))}
                <Td className="font-semibold">{qty(r.total_pcs)}</Td>
                <Td>{money(r.income)}</Td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <Td colSpan={columns.length + 3} className="py-3 text-neutral-500">
                  No receiving records for this date.
                </Td>
              </tr>
            )}
            <tr className="font-bold">
              <Td className="text-left">TOTAL</Td>
              {columns.map((c) => (
                <Td key={c.key}>{qty(totals[c.key])}</Td>
              ))}
              <Td>{qty(data.hotel_receipts.total_pcs)}</Td>
              <Td>{money(data.hotel_receipts.total_income)}</Td>
            </tr>
          </tbody>
        </table>
      </div>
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
  const Row = ({ label, value, bold }: { label: string; value: number; bold?: boolean }) => (
    <div className={`flex justify-between text-[10px] ${bold ? 'font-bold' : ''}`}>
      <span>{label}</span>
      <span>{money(value)}</span>
    </div>
  )
  return (
    <div className="mt-3 grid grid-cols-2 gap-8">
      <div>
        <div className="mb-1 text-[11px] font-bold">INCOME</div>
        <Row label="Hotels Income" value={inc.hotel_income} />
        <Row label="Shops Income" value={inc.shop_income} />
        <Row label="Other Income" value={inc.other_income} />
        <Row label="TOTAL INCOME" value={inc.total_income} bold />
        <div className="mt-2 text-[10px]">Less: Total Expenses</div>
        <div className="text-[11px] font-bold">NET {net >= 0 ? 'PROFIT' : '(LOSS)'}</div>
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold">EXPENSES</div>
        <Row label="Fuel" value={exp.fuel} />
        <Row label="Chemical" value={exp.chemical} />
        <Row label="Electricity" value={exp.electricity} />
        <Row label="Water" value={exp.water} />
        <Row label="Others" value={exp.others} />
        <Row label="TOTAL EXPENSES" value={exp.total} bold />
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
    <div className={`dr-page ${PAGE_W} mx-auto mt-6 border border-neutral-400 bg-white p-4 text-black shadow-sm`}>
      <SheetHeader title="DAILY REPORT" date={data.date} />
      <ShopDeliverySheet data={data} />
      <VehicleSheet logs={data.vehicle_logs} />
      <ReceiptsSheet data={data} />
      <MoneySheet data={data} mgmtDaily={mgmtDaily} expenses={expenses} />
      <div className="mt-3">
        <div className="mb-1 text-[11px] font-bold">REMARKS / SPECIAL NOTES</div>
        <div className="min-h-[40px] whitespace-pre-wrap border-b border-neutral-400 text-[10px]">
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

function numOrNull(v: string): number | null {
  if (v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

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

  const logInput = (label: string, value: string, onChange: (v: string) => void, type = 'text') => (
    <label className="flex flex-col text-[10px] text-neutral-600">
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-neutral-300 px-1.5 py-1 text-[11px]"
      />
    </label>
  )

  const remarksText = remarksDirty ? remarks : data?.remarks ?? ''

  const printReport = () => {
    const style = document.createElement('style')
    style.textContent = `
@page { size: A3 portrait; margin: 10mm; }
@media print {
  body * { visibility: hidden; }
  #dr-print, #dr-print * { visibility: visible; }
  #dr-print { position: absolute; left: 0; top: 0; width: 100%; }
  .dr-page { width: 100% !important; min-width: 0 !important; margin: 0 !important; box-shadow: none !important; border: none !important; page-break-after: always; }
  .dr-page:last-child { page-break-after: auto; }
}`
    document.head.appendChild(style)
    const cleanup = () => style.remove()
    window.addEventListener('afterprint', cleanup, { once: true })
    setTimeout(cleanup, 60000)
    window.print()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Daily Records (A3)</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value)
            setRemarksDirty(false)
            setEditingLog(null)
          }}
          className="rounded border border-neutral-300 px-2 py-1 text-sm"
        />
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="rounded border border-neutral-300 px-3 py-1 text-sm disabled:opacity-50"
        >
          Refresh
        </button>
        <button
          onClick={printReport}
          disabled={!data}
          className="rounded bg-neutral-900 px-3 py-1 text-sm text-white disabled:opacity-50"
        >
          Print / Save PDF
        </button>
        <button
          onClick={() => data && generateDailyRecordsPdf({ data, mgmtDaily, expenses: expenseSummary })}
          disabled={!data}
          className="rounded border border-neutral-300 px-3 py-1 text-sm disabled:opacity-50"
        >
          Download PDF
        </button>
      </div>

      {isLoading && <div className="text-sm text-neutral-500">Loading daily records…</div>}
      {isError && (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Could not load daily records. Check that bill-service and management services are reachable.
        </div>
      )}

      {data && (
        <>
          {/* Vehicle log entry */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="mb-2 text-sm font-semibold">Vehicle Log — {data.date}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-left text-neutral-500">
                    <th className="py-1 pr-2">Vehicle</th>
                    <th className="py-1 pr-2">Driver</th>
                    <th className="py-1 pr-2">Trips</th>
                    <th className="py-1 pr-2">Start KM</th>
                    <th className="py-1 pr-2">End KM</th>
                    <th className="py-1 pr-2">Fuel L</th>
                    <th className="py-1 pr-2">Fuel Rs.</th>
                    <th className="py-1 pr-2">Note</th>
                    <th className="py-1" />
                  </tr>
                </thead>
                <tbody>
                  {data.vehicle_logs.map((v) =>
                    editingLog?.id === v.id && editForm ? (
                      <tr key={v.id} className="border-t">
                        {(['vehicle_no', 'driver', 'trips', 'start_km', 'end_km', 'fuel_liters', 'fuel_amount', 'note'] as const).map((f) => {
                          const isNum = f !== 'vehicle_no' && f !== 'driver' && f !== 'note'
                          return (
                            <td key={f} className="py-1 pr-2">
                              <input
                                type={isNum ? 'number' : 'text'}
                                value={editForm[f] == null ? '' : String(editForm[f])}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    [f]: isNum ? numOrNull(e.target.value) : e.target.value,
                                  } as VehicleLogInput)
                                }
                                className="w-full rounded border border-neutral-300 px-1 py-0.5"
                              />
                            </td>
                          )
                        })}
                        <td className="py-1">
                          <button
                            onClick={() => updateLog.mutate({ id: v.id, payload: { ...editForm, log_date: date } })}
                            className="mr-1 rounded bg-neutral-900 px-2 py-0.5 text-white"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => {
                              setEditingLog(null)
                              setEditForm(null)
                            }}
                            className="rounded border px-2 py-0.5"
                          >
                            Cancel
                          </button>
                        </td>
                      </tr>
                    ) : (
                      <tr key={v.id} className="border-t">
                        <td className="py-1 pr-2 font-medium">{v.vehicle_no}</td>
                        <td className="py-1 pr-2">{v.driver ?? '—'}</td>
                        <td className="py-1 pr-2">{v.trips}</td>
                        <td className="py-1 pr-2">{qty(v.start_km)}</td>
                        <td className="py-1 pr-2">{qty(v.end_km)}</td>
                        <td className="py-1 pr-2">{qty(v.fuel_liters)}</td>
                        <td className="py-1 pr-2">{money(v.fuel_amount)}</td>
                        <td className="py-1 pr-2 text-neutral-600">{v.note ?? ''}</td>
                        <td className="py-1 whitespace-nowrap">
                          <button onClick={() => startEdit(v)} className="mr-1 text-blue-600 hover:underline">
                            Edit
                          </button>
                          <button
                            onClick={() => deleteLog.mutate(v.id)}
                            className="text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    )
                  )}
                  {data.vehicle_logs.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-2 text-neutral-500">
                        No vehicle movements recorded for this date.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-4 lg:grid-cols-8">
              {logInput('Vehicle No.', newLog.vehicle_no, (v) => setNewLog({ ...newLog, vehicle_no: v }))}
              {logInput('Driver', newLog.driver ?? '', (v) => setNewLog({ ...newLog, driver: v }))}
              {logInput('Trips', String(newLog.trips ?? 0), (v) => setNewLog({ ...newLog, trips: Number(v) || 0 }), 'number')}
              {logInput('Start KM', newLog.start_km == null ? '' : String(newLog.start_km), (v) => setNewLog({ ...newLog, start_km: numOrNull(v) }), 'number')}
              {logInput('End KM', newLog.end_km == null ? '' : String(newLog.end_km), (v) => setNewLog({ ...newLog, end_km: numOrNull(v) }), 'number')}
              {logInput('Fuel L', newLog.fuel_liters == null ? '' : String(newLog.fuel_liters), (v) => setNewLog({ ...newLog, fuel_liters: numOrNull(v) }), 'number')}
              {logInput('Fuel Rs.', newLog.fuel_amount == null ? '' : String(newLog.fuel_amount), (v) => setNewLog({ ...newLog, fuel_amount: numOrNull(v) }), 'number')}
              {logInput('Note', newLog.note ?? '', (v) => setNewLog({ ...newLog, note: v }))}
            </div>
            <button
              onClick={() => createLog.mutate()}
              disabled={!newLog.vehicle_no.trim() || createLog.isPending}
              className="mt-2 rounded bg-[var(--brand)] px-3 py-1 text-xs text-white disabled:opacity-50"
            >
              Add Vehicle Log
            </button>
          </div>

          {/* Remarks */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="mb-2 text-sm font-semibold">Remarks / Special Notes</h2>
            <textarea
              value={remarksText}
              onChange={(e) => {
                setRemarks(e.target.value)
                setRemarksDirty(true)
              }}
              rows={3}
              className="w-full rounded border border-neutral-300 px-2 py-1.5 text-sm"
              placeholder="Notes for this day…"
            />
            <button
              onClick={() => saveRemarks.mutate()}
              disabled={!remarksDirty || saveRemarks.isPending}
              className="mt-2 rounded border border-neutral-300 px-3 py-1 text-xs disabled:opacity-50"
            >
              {saveRemarks.isPending ? 'Saving…' : 'Save Remarks'}
            </button>
          </div>

          {/* A3 preview */}
          <div id="dr-print" className="space-y-6 overflow-x-auto pb-8">
            <BalanceSheet data={data} />
            <DailyReportSheet data={data} mgmtDaily={mgmtDaily} expenses={expenseSummary} />
          </div>
        </>
      )}
    </div>
  )
}
