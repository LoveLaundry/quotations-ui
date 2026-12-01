import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { employeesApi, attendanceApi, holidaysApi } from '../api/management-api'
import { toast } from 'sonner'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Trash2, X, Pencil, Plus, Table2 } from 'lucide-react'
import { useDataGrid } from '../../../hooks/use-data-grid'
import { useEnterFlow } from '../../../hooks/use-enter-flow'
import { useEscape } from '../../../hooks/use-escape'
import { ConfirmDialog } from '../../../components/ui/confirm-dialog'
import { EmptyState } from '../../../components/ui/empty-state'
import { buildStaffSummary, type AttendanceRecord } from '../utils/attendance-summary'
import { buildSalaryForecast } from '../utils/salary-forecast'
import { addDaysISO, currentMonth, currentYear, daysInMonth, todayISO, weekdayOfISO } from '../../../lib/time'
import { invalidateResource } from '../../../cache/invalidation'
import { Portal } from '../../../components/ui/portal'

const STATUSES = ['PRESENT', 'HALF_DAY', 'PAID_LEAVE', 'UNPAID_LEAVE', 'ABSENT'] as const
const STATUS_LABEL: Record<string, string> = {
  PRESENT: 'Present', HALF_DAY: 'Half Day', PAID_LEAVE: 'Paid Leave',
  ON_LEAVE: 'Paid Leave', UNPAID_LEAVE: 'Unpaid Leave', ABSENT: 'Absent',
}
const STATUS_STYLE: Record<string, string> = {
  PRESENT: 'bg-[var(--success-soft)] text-[var(--success-text)]',
  HALF_DAY: 'bg-[var(--warning-soft)] text-[var(--warning-text)]',
  PAID_LEAVE: 'bg-[var(--info-soft)] text-[var(--info-text)]',
  ON_LEAVE: 'bg-[var(--info-soft)] text-[var(--info-text)]',
  UNPAID_LEAVE: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
  ABSENT: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
}
const CELL_STYLE: Record<string, string> = {
  PRESENT: 'bg-[var(--success-soft)] text-[var(--success-text)]',
  HALF_DAY: 'bg-[var(--warning-soft)] text-[var(--warning-text)]',
  PAID_LEAVE: 'bg-[var(--info-soft)] text-[var(--info-text)]',
  ON_LEAVE: 'bg-[var(--info-soft)] text-[var(--info-text)]',
  UNPAID_LEAVE: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
  ABSENT: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
}
const CELL_CODE: Record<string, string> = {
  PRESENT: 'P', HALF_DAY: 'H', PAID_LEAVE: 'L', ON_LEAVE: 'L', UNPAID_LEAVE: 'U', ABSENT: 'A',
}

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function monthRange(year: number, month: number) {
  const firstDow = weekdayOfISO(`${year}-${String(month).padStart(2, '0')}-01`)
  const numDays = daysInMonth(year, month)
  const days: string[] = []
  for (let day = 1; day <= numDays; day++) {
    days.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
  }
  return { days, firstDow, numDays }
}

export default function AttendancePage() {
  const qc = useQueryClient()
  const [selectedEmp, setSelectedEmp] = useState('')
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single')
  const [year, setYear] = useState(currentYear())
  const [month, setMonth] = useState(currentMonth())
  const [pickedDates, setPickedDates] = useState<Set<string>>(new Set())
  const [bulkStatus, setBulkStatus] = useState<string>('PRESENT')
  const [bulkOt, setBulkOt] = useState(0)
  const [editDate, setEditDate] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<any>(null)
  const [quickDate, setQuickDate] = useState<string | null>(null)
  const [quickOt, setQuickOt] = useState(0)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  useEscape(!!editDate, () => setEditDate(null))
  useEscape(!!quickDate, () => setQuickDate(null))
  const todayStr = useMemo(() => todayISO(), [])

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(monthRange(year, month).numDays).padStart(2, '0')}`

  const { data: employees = [] } = useQuery({
    queryKey: ['mgmt-employees'],
    queryFn: () => employeesApi.list('').then(r => r.data),
  })

  const { data: attendance = [], isLoading: attLoading } = useQuery({
    queryKey: ['attendance', selectedEmp, year, month],
    queryFn: () => attendanceApi.list(selectedEmp, { start_date: startDate, end_date: endDate }).then(r => r.data),
    enabled: !!selectedEmp,
  })

  const { data: summary } = useQuery({
    queryKey: ['attendance-summary', selectedEmp, year, month],
    queryFn: () => attendanceApi.summary(selectedEmp, startDate, endDate).then(r => r.data),
    enabled: !!selectedEmp,
  })

  const { data: holidaysData } = useQuery({
    queryKey: ['holidays', year],
    queryFn: () => holidaysApi.list(year).then(r => r.data),
  })

  const holidaySet = useMemo(() => {
    const set = new Set<string>()
    for (const h of holidaysData || []) {
      if (h.date) set.add(h.date)
      if (h.start_date && h.start_date !== h.date) set.add(h.start_date)
      if (h.end_date && h.end_date !== h.start_date && h.end_date !== h.date) {
        const from = h.start_date || h.date
        for (let day = from; day <= h.end_date; day = addDaysISO(day, 1)) set.add(day)
      }
    }
    return set
  }, [holidaysData])

  const { days, firstDow } = useMemo(() => monthRange(year, month), [year, month])

  const grid = useDataGrid({ columns: 7, rows: Math.max(1, Math.ceil(days.length / 7)) })
  const editFlow = useEnterFlow<HTMLDivElement>()

  const byDate = useMemo(() => {
    const map: Record<string, any> = {}
    for (const rec of attendance) map[rec.date || rec.day] = rec
    return map
  }, [attendance])

  const { data: allRecords = [] } = useQuery({
    queryKey: ['attendance-all', year, month],
    queryFn: () => attendanceApi.listRange(startDate, endDate).then(r => r.data as AttendanceRecord[]),
    enabled: viewMode === 'all',
  })

  const allByEmp = useMemo(
    () => buildStaffSummary(allRecords, holidaysData),
    [allRecords, holidaysData],
  )

  const activeStaff = useMemo(
    () => (employees as any[]).filter(e => e.is_active !== false && e.attendance_required !== false),
    [employees],
  )

  const empDayMap = useMemo(() => {
    const map: Record<string, Record<string, any>> = {}
    for (const rec of allRecords) {
      const empId = rec.employee_id
      const day = rec.date || rec.day
      if (!empId || !day) continue
      map[empId] ??= {}
      map[empId][day] = rec
    }
    return map
  }, [allRecords])

  const createMut = useMutation({
    mutationFn: (data: any) => attendanceApi.create(selectedEmp, data),
    onSuccess: () => {
      toast.success('Attendance saved')
      setEditDate(null)
      setQuickDate(null)
      invalidateResource(qc, 'attendance')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to save attendance'),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => attendanceApi.update(id, data),
    onSuccess: () => {
      toast.success('Attendance updated')
      setEditDate(null)
      invalidateResource(qc, 'attendance')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to update attendance'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => attendanceApi.remove(id),
    onSuccess: () => {
      toast.success('Record deleted')
      setEditDate(null)
      setDeleteTarget(null)
      invalidateResource(qc, 'attendance')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to delete record'),
  })

  const bulkMut = useMutation({
    mutationFn: () => attendanceApi.bulkSet(selectedEmp, Array.from(pickedDates), bulkStatus, bulkOt || undefined),
    onSuccess: () => {
      toast.success(`${pickedDates.size} record(s) saved as ${STATUS_LABEL[bulkStatus] || bulkStatus}`)
      setPickedDates(new Set())
      invalidateResource(qc, 'attendance')
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Bulk save failed'),
  })

  const togglePick = (d: string) => {
    setPickedDates(prev => { const n = new Set(prev); n.has(d) ? n.delete(d) : n.add(d); return n })
  }

  const goPrev = () => {
    if (month === 1) { setYear(year - 1); setMonth(12) } else setMonth(month - 1)
    setPickedDates(new Set()); setEditDate(null); setQuickDate(null)
  }

  const goNext = () => {
    if (month === 12) { setYear(year + 1); setMonth(1) } else setMonth(month + 1)
    setPickedDates(new Set()); setEditDate(null); setQuickDate(null)
  }

  const goToday = () => {
    setYear(currentYear()); setMonth(currentMonth())
    setPickedDates(new Set()); setEditDate(null); setQuickDate(null)
  }

  const openEdit = (day: string, rec: any) => {
    setEditDate(day)
    setEditForm({
      status: rec?.status || 'ABSENT',
      overtime_hours: rec?.overtime_hours || 0,
      check_in_time: rec?.check_in_time || '',
      check_out_time: rec?.check_out_time || '',
      notes: rec?.notes || '',
    })
  }

  const saveEdit = () => {
    if (!editDate) return
    const rec = byDate[editDate]
    if (rec?.id) {
      updateMut.mutate({ id: rec.id, data: editForm })
    } else {
      createMut.mutate({ employee_id: selectedEmp, date: editDate, ...editForm })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Attendance Entry</h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-1">Track daily attendance, leave and overtime by employee or across the whole staff.</p>
        </div>
      </div>

      {/* Summary card */}
      {summary && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[13px] font-medium text-[var(--text-muted)]">
              {summary.start_date} → {summary.end_date}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Worked', value: summary.worked_days, color: 'text-[var(--success-text)]' },
              { label: 'Half Days', value: summary.half_days, color: 'text-[var(--warning-text)]' },
              { label: 'Paid Leave', value: summary.paid_leave_days, color: 'text-[var(--text-primary)]' },
              { label: 'Unpaid', value: summary.unpaid_leave_days + summary.absent_days, color: 'text-[var(--danger-text)]' },
              { label: 'OT (hrs)', value: summary.overtime_hours, color: 'text-[var(--text-primary)]' },
              { label: 'Holidays', value: summary.holiday_count, color: 'text-[var(--text-muted)]' },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-lg bg-[var(--surface-2)] px-3 py-3 text-center">
                <div className={`text-xl font-bold tabular-nums ${color}`}>{value}</div>
                <div className="text-[11px] font-medium text-[var(--text-muted)] mt-0.5">{label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2 text-[var(--text-primary)]">
            <CalendarDays size={18} className="text-[var(--text-muted)]" /> Monthly Attendance
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
              <button
                onClick={() => setViewMode('single')}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors ${viewMode === 'single' ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>
                Single
              </button>
              <button
                onClick={() => setViewMode('all')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors ${viewMode === 'all' ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>
                <Table2 size={14} /> All Staff
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={goPrev} aria-label="Previous month" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]" title="Previous month">
                <ChevronLeft size={16} />
              </button>
              <button onClick={goToday} className="h-9 px-3 rounded-lg border border-[var(--border)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-2)]" title="Jump to today">
                Today
              </button>
              <button onClick={goNext} aria-label="Next month" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]" title="Next month">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {viewMode === 'single' && (
            <div>
              <label className="text-sm font-medium text-[var(--text-muted)]">Employee</label>
              <select value={selectedEmp} onChange={e => { setSelectedEmp(e.target.value); setPickedDates(new Set()) }}
                className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
                <option value="">Select Employee</option>
                {employees.filter((e: any) => e.is_active && e.attendance_required !== false).map((e: any) => (
                  <option key={e.id} value={e.id}>{e.name} ({e.salary_type || 'MONTHLY'})</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="text-sm font-medium text-[var(--text-muted)]">Year</label>
            <input type="number" value={year}
              onChange={e => { setYear(Number(e.target.value)); setPickedDates(new Set()) }}
              className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
          </div>
          <div>
            <label className="text-sm font-medium text-[var(--text-muted)]">Month</label>
            <select value={month}
              onChange={e => { setMonth(Number(e.target.value)); setPickedDates(new Set()) }}
              className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
              {['January','February','March','April','May','June','July','August','September','October','November','December'].map((m, i) => (
                <option key={i + 1} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        {viewMode === 'single' ? (<>
        {!selectedEmp ? (
          <EmptyState
            bare
            kind="search"
            title="Select an employee"
            description="Choose an employee to view and mark their monthly attendance."
          />
        ) : (
        <>
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <div onKeyDown={grid.handleKeyDown} className="grid grid-cols-7 gap-px bg-[var(--border)] min-w-[640px]">
            {DAY_NAMES.map(dn => (
              <div key={dn} className="bg-[var(--surface-2)] px-2 py-2.5 text-center text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide">{dn}</div>
            ))}
            {Array.from({ length: firstDow }).map((_, i) => (
              <div key={`blank-${i}`} className="bg-[var(--surface-2)] min-h-24" />
            ))}
            {days.map((d: string, i: number) => {
              const rec = byDate[d]
              const dow = weekdayOfISO(d)
              const picked = pickedDates.has(d)
              const isHoliday = holidaySet.has(d)
              const isWeekend = dow === 0 || dow === 6
              const isToday = d === todayStr
              const cellBg = isHoliday
                ? 'bg-[var(--warning-soft)]'
                : isWeekend
                ? 'bg-[var(--surface-2)]'
                : 'bg-[var(--surface)]'
              return (
                <div key={d} onClick={() => togglePick(d)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); togglePick(d) } }}
                  ref={grid.registerCell(Math.floor(i / 7), i % 7)} tabIndex={0}
                  aria-label={`${d}${rec ? `, ${STATUS_LABEL[rec.status] || rec.status}` : ', no record'}${picked ? ', selected' : ''}`}
                  className={`${cellBg} min-h-24 p-2 cursor-pointer flex flex-col gap-1.5 border-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${picked ? 'ring-2 ring-[var(--brand)] ring-inset' : ''} ${isToday ? 'ring-2 ring-[var(--danger)] ring-inset' : ''}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className={`inline-flex min-w-6 items-center justify-center text-[13px] font-semibold leading-none ${isToday ? 'rounded-full bg-[var(--danger)] px-1.5 py-1 text-white' : 'text-[var(--text-primary)]'}`}>
                      {Number(d.slice(8))}
                    </span>
                    {isHoliday && <span className="text-[10px] font-semibold text-[var(--warning-text)]">Holiday</span>}
                  </div>
                  <div className="mt-auto flex flex-col items-start gap-1">
                    {rec ? (
                      <button
                        onClick={e => { e.stopPropagation(); openEdit(d, rec) }}
                        className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${STATUS_STYLE[rec.status] || STATUS_STYLE.ABSENT}`}>
                        {STATUS_LABEL[rec.status] || rec.status}
                      </button>
                    ) : (
                      <button
                        onClick={e => { e.stopPropagation(); setQuickDate(d); setQuickOt(0) }}
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] font-medium"
                        title="Quick save status">
                        <Plus size={11} /> Add
                      </button>
                    )}
                    {rec?.overtime_hours > 0 && (
                      <span className="text-[11px] text-[var(--text-muted)]">OT {rec.overtime_hours}h</span>
                    )}
                    {picked && <span className="text-[11px] text-[var(--brand-text)] flex items-center gap-1"><Check size={11} /> Selected</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {attLoading && <p className="text-sm text-[var(--text-muted)]">Loading attendance...</p>}

        <div className="flex flex-wrap items-end gap-3 border-t border-[var(--border)] pt-4">
          <div>
            <label className="text-sm font-medium text-[var(--text-muted)]">Bulk status</label>
            <div className="relative">
              <select value={bulkStatus} onChange={e => setBulkStatus(e.target.value)}
                className="w-40 mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)] appearance-none pr-8">
                {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <ChevronDown size={16} className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-faint)] pointer-events-none" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-[var(--text-muted)]">Overtime hrs</label>
            <input type="number" value={bulkOt}
              onChange={e => setBulkOt(Number(e.target.value) || 0)}
              className="w-24 mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
          </div>
          <button onClick={() => bulkMut.mutate()}
            disabled={!selectedEmp || pickedDates.size === 0 || bulkMut.isPending}
            className="px-4 py-2 bg-[var(--brand)] text-white rounded-lg hover:opacity-90 disabled:opacity-50 text-sm font-medium">
            Apply to {pickedDates.size} selected day(s)
          </button>
          {pickedDates.size > 0 && (
            <button onClick={() => setPickedDates(new Set())}
              className="px-3 py-2 border border-[var(--border)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--surface-2)]"><X size={16} /></button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[var(--text-muted)] pt-3 border-t border-[var(--border)]">
          <span className="inline-flex items-center gap-1"><span className="font-semibold text-[var(--warning-text)]">Holiday</span></span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-[var(--surface-2)] border border-[var(--border)]" /> Weekend</span>
          {STATUSES.map((s) => (
            <span key={s} className={`px-2 py-0.5 rounded-full font-medium ${STATUS_STYLE[s]}`}>{STATUS_LABEL[s]}</span>
          ))}
        </div>
        </>
        )}
        </>) : (
        <div className="space-y-5">
          {activeStaff.length === 0 ? (
            <EmptyState
              bare
              kind="search"
              title="No employees found"
              description="No active employees match the current search or filters."
            />
          ) : (
            <>
              {/* Month summary per employee */}
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-2)]">
                      <th className="px-4 py-3 font-medium">Employee</th>
                      <th className="px-3 py-3 font-medium text-center">Worked</th>
                      <th className="px-3 py-3 font-medium text-center">Half Days</th>
                      <th className="px-3 py-3 font-medium text-center">Paid Leave</th>
                      <th className="px-3 py-3 font-medium text-center">Unpaid/Absent</th>
                      <th className="px-3 py-3 font-medium text-center">OT hrs</th>
                      <th className="px-3 py-3 font-medium text-center">Forecast (month)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeStaff.map((e: any) => {
                      const s = allByEmp[e.id] || { worked_days: 0, half_days: 0, paid_leave_days: 0, unpaid_days: 0, overtime_hours: 0, holiday_count: 0 }
                      const forecast = buildSalaryForecast(e, s.overtime_hours, { year, month, holidays: holidaysData })
                      return (
                        <tr key={e.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]/60">
                          <td className="px-4 py-3">
                            <p className="font-medium leading-tight text-[var(--text-primary)]">{e.name}</p>
                            <p className="text-xs text-[var(--text-muted)]">{e.employee_code ? `#${e.employee_code}` : ''} {e.department || ''}</p>
                          </td>
                          <td className="px-3 py-3 text-center font-semibold text-[var(--success-text)]">{s.worked_days}</td>
                          <td className="px-3 py-3 text-center text-[var(--warning-text)]">{s.half_days}</td>
                          <td className="px-3 py-3 text-center text-[var(--text-primary)]">{s.paid_leave_days}</td>
                          <td className="px-3 py-3 text-center text-[var(--danger-text)]">{s.unpaid_days}</td>
                          <td className="px-3 py-3 text-center text-[var(--text-primary)]">{s.overtime_hours || 0}</td>
                          <td className="px-3 py-3 text-center">
                            <span className="font-bold tabular-nums text-[var(--text-primary)]">LKR {forecast.projected.toLocaleString()}</span>
                            <span className="block text-[10px] text-[var(--text-muted)]" title={`Base ${forecast.base.toLocaleString()} + allowance ${forecast.allowance.toLocaleString()} + OT ${forecast.overtime.toLocaleString()} − EPF ${forecast.epf.toLocaleString()} (${forecast.method})`}>
                              if all remaining days attended
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Monthly matrix: each employee × each day */}
              <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
                <div className="min-w-fit">
                  <div className="grid" style={{ gridTemplateColumns: `160px repeat(${days.length}, 38px)` }}>
                    <div className="sticky left-0 top-0 z-20 bg-[var(--surface-2)] px-3 py-2 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wide border-b border-r border-[var(--border)]">Employee</div>
                    {days.map((d: string) => {
                      const dow = weekdayOfISO(d)
                      const isHoliday = holidaySet.has(d)
                      const isWeekend = dow === 0 || dow === 6
                      const isToday = d === todayStr
                      return (
                        <div key={d} className={`sticky top-0 z-10 border-b border-r border-[var(--border)] text-center text-[12px] font-semibold py-2 ${isToday ? 'bg-[var(--danger-soft)] text-[var(--danger-text)]' : isHoliday ? 'bg-[var(--warning-soft)] text-[var(--warning-text)]' : isWeekend ? 'bg-[var(--surface-2)] text-[var(--text-faint)]' : 'bg-[var(--surface-2)] text-[var(--text-muted)]'}`}>
                          {Number(d.slice(8))}{isHoliday ? '·H' : ''}
                        </div>
                      )
                    })}
                  </div>
                  {activeStaff.map((e: any) => {
                    const dayMap = empDayMap[e.id] || {}
                    return (
                      <div key={e.id} className="grid" style={{ gridTemplateColumns: `160px repeat(${days.length}, 38px)` }}>
                        <div className="sticky left-0 z-10 flex items-center gap-2 border-b border-r border-[var(--border)] px-3 py-2 bg-[var(--surface)]">
                          <span className="truncate text-[12px] font-medium text-[var(--text-primary)]">{e.name}</span>
                        </div>
                        {days.map((d: string) => {
                          const rec = dayMap[d]
                          const dow = weekdayOfISO(d)
                          const isHoliday = holidaySet.has(d)
                          const isWeekend = dow === 0 || dow === 6
                          const bg = isHoliday ? 'bg-[var(--warning-soft)]' : isWeekend ? 'bg-[var(--surface-2)]' : 'bg-[var(--surface)]'
                          return (
                            <div key={d} title={rec ? `${e.name} · ${d} · ${STATUS_LABEL[rec.status] || rec.status}${rec.overtime_hours > 0 ? ` · OT ${rec.overtime_hours}h` : ''}` : `${e.name} · ${d}`}
                              className={`relative border-b border-r border-[var(--border)] flex items-center justify-center text-[12px] font-semibold py-2 ${rec ? (CELL_STYLE[rec.status] || '') : bg}`}>
                              {rec ? (<>
                                {CELL_CODE[rec.status] || rec.status}
                                {rec.overtime_hours > 0 && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full bg-[var(--text-muted)]" />}
                              </>) : <span className="text-[var(--text-faint)]">·</span>}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2.5 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)]">
                  {STATUSES.map(s => (
                    <span key={s} className="inline-flex items-center gap-1.5">
                      <span className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${CELL_STYLE[s]}`}>{CELL_CODE[s]}</span>
                      {STATUS_LABEL[s]}
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1"><span className="font-semibold text-[var(--warning-text)]">·H</span> Holiday</span>
                  <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm bg-[var(--surface-2)] border border-[var(--border)]" /> Weekend</span>
                  <span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)]" /> OT</span>
                </div>
              </div>
            </>
          )}
        </div>
        )}
      </div>

      {/* Edit modal */}
      {editDate && editForm && (
        <Portal><div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setEditDate(null)}>
          <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-5 sm:p-6 w-full max-w-[420px] space-y-4 shadow-[var(--shadow-lg)]" onClick={e => e.stopPropagation()} ref={editFlow.ref} onKeyDown={editFlow.handleKeyDown}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2 text-[var(--text-primary)]">
                <Pencil size={16} /> {editDate}
              </h3>
              <button onClick={() => setEditDate(null)} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"><X size={18} /></button>
            </div>

            <div>
              <label className="text-sm font-medium text-[var(--text-muted)]">Status</label>
              <select value={editForm.status} onChange={e => setEditForm({ ...editForm, status: e.target.value })}
                className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
                {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-[var(--text-muted)]">Overtime (hrs)</label>
                <input type="number" step="0.5" value={editForm.overtime_hours}
                  onChange={e => setEditForm({ ...editForm, overtime_hours: Number(e.target.value) || 0 })}
                  className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
              </div>
              <div>
                <label className="text-sm font-medium text-[var(--text-muted)]">Check-in</label>
                <input type="time" value={editForm.check_in_time}
                  onChange={e => setEditForm({ ...editForm, check_in_time: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-[var(--text-muted)]">Check-out</label>
                <input type="time" value={editForm.check_out_time}
                  onChange={e => setEditForm({ ...editForm, check_out_time: e.target.value })}
                  className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
              </div>
              <div />
            </div>

            <div>
              <label className="text-sm font-medium text-[var(--text-muted)]">Notes</label>
              <input value={editForm.notes}
                onChange={e => setEditForm({ ...editForm, notes: e.target.value })}
                className="w-full mt-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" placeholder="Optional notes" />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button onClick={saveEdit}
                disabled={updateMut.isPending || createMut.isPending}
                className="flex-1 px-4 py-2 bg-[var(--brand)] text-white rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50">
                Save
              </button>
              {byDate[editDate]?.id && (
                <button onClick={() => setDeleteTarget(byDate[editDate].id)}
                  disabled={deleteMut.isPending}
                  className="px-4 py-2 bg-[var(--surface)] border border-[var(--danger-border)] text-[var(--danger-text)] rounded-lg text-sm font-medium hover:bg-[var(--danger-soft)] disabled:opacity-50 flex items-center gap-1">
                  <Trash2 size={14} /> Delete
                </button>
              )}
            </div>
          </div>
        </div></Portal>
      )}
    {/* Quick save card */}
      {quickDate && (
        <Portal><div className="fixed inset-0 bg-black/30 flex items-center justify-center z-40 p-4" onClick={() => setQuickDate(null)}>
          <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-5 w-full max-w-[320px] space-y-3 shadow-[var(--shadow-lg)]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-2 text-sm text-[var(--text-primary)]">
                <Check size={15} className="text-[var(--success-text)]" /> Quick save — {quickDate}
              </h3>
              <button onClick={() => setQuickDate(null)} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-2)]"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {STATUSES.map(s => (
                <button
                  key={s}
                  onClick={() => {
                    createMut.mutate({
                      employee_id: selectedEmp,
                      date: quickDate,
                      status: s,
                      overtime_hours: quickOt || 0,
                      check_in_time: '',
                      check_out_time: '',
                      notes: '',
                    })
                    setQuickDate(null)
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-left hover:-translate-y-0.5 transition border border-transparent ${STATUS_STYLE[s]}`}>
                  {STATUS_LABEL[s]}
                  <span className="ml-auto text-[11px] opacity-60">{s.replace('_', ' ')}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
              <label className="text-xs text-[var(--text-muted)]">OT hrs</label>
              <input type="number" step="0.5" min="0" value={quickOt}
                onChange={e => setQuickOt(Number(e.target.value) || 0)}
                className="w-20 px-2 py-1 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
              <button
                onClick={() => { setEditDate(quickDate); setEditForm({ status: 'PRESENT', overtime_hours: quickOt || 0, check_in_time: '', check_out_time: '', notes: '' }); setQuickDate(null) }}
                className="ml-auto text-xs text-[var(--brand-text)] hover:underline">
                Detailed…
              </button>
            </div>
          </div>
        </div></Portal>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this attendance record?"
        message="This attendance record will be permanently removed."
        confirmLabel="Delete"
        loading={deleteMut.isPending}
        onConfirm={() => { if (deleteTarget) deleteMut.mutate(deleteTarget) }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}