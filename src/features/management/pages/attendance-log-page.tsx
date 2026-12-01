import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { employeesApi, attendanceApi } from '../api/management-api'
import { toast } from 'sonner'
import { Save, CalendarDays, CheckCircle2, UserRound } from 'lucide-react'
import { EmptyState } from '../../../components/ui/empty-state'
import { todayISO } from '../../../lib/time'
import { invalidateResource } from '../../../cache/invalidation'

const STATUSES = ['PRESENT', 'HALF_DAY', 'PAID_LEAVE', 'UNPAID_LEAVE', 'ABSENT'] as const
const STATUS_LABEL: Record<string, string> = {
  PRESENT: 'Present',
  HALF_DAY: 'Half Day',
  PAID_LEAVE: 'Paid Leave',
  UNPAID_LEAVE: 'Unpaid Leave',
  ABSENT: 'Absent',
}
const STATUS_COLORS: Record<string, string> = {
  PRESENT: 'bg-[var(--success-soft)] text-[var(--success-text)]',
  HALF_DAY: 'bg-[var(--warning-soft)] text-[var(--warning-text)]',
  PAID_LEAVE: 'bg-[var(--info-soft)] text-[var(--info-text)]',
  UNPAID_LEAVE: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
  ABSENT: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
}

interface Row {
  status: string
  overtime_hours: string
}

export default function AttendanceLogPage() {
  const qc = useQueryClient()
  const today = useMemo(() => todayISO(), [])
  const [logDate, setLogDate] = useState(today)

  const { data: employees = [], isLoading: employeesLoading } = useQuery({
    queryKey: ['mgmt-attendance-log-employees'],
    queryFn: () => employeesApi.list('').then(r => r.data as any[]),
  })

  const activeEmployees = useMemo(
    () => employees.filter((e: any) => e.is_active !== false && e.attendance_required !== false),
    [employees],
  )

  const fixedSalaryEmployees = useMemo(
    () => employees.filter((e: any) => e.is_active !== false && e.attendance_required === false),
    [employees],
  )

  const { data: existingRecs = [], isLoading: recordsLoading, refetch: refetchRecs } = useQuery({
    queryKey: ['mgmt-attendance-log-records', logDate],
    queryFn: () => attendanceApi.listForDate(logDate).then(r => r.data as any[]),
  })

  const [rows, setRows] = useState<Record<string, Row>>({})

  useEffect(() => {
    const map: Record<string, Row> = {}
    for (const e of activeEmployees as any[]) {
      const rec = (existingRecs as any[]).find((r: any) => r.employee_id === e.id)
      map[e.id] = {
        status: rec?.status || 'PRESENT',
        overtime_hours: rec?.overtime_hours ? String(rec.overtime_hours) : '0',
      }
    }
    setRows(map)
  }, [activeEmployees, existingRecs])

  const setCell = (empId: string, key: keyof Row, value: string) => {
    setRows(prev => ({ ...prev, [empId]: { ...prev[empId], [key]: value } }))
  }

  const saveMut = useMutation({
    mutationFn: () => {
      const records = (activeEmployees as any[]).map((e: any) => ({
        employee_id: e.id,
        status: rows[e.id]?.status || 'PRESENT',
        overtime_hours: parseFloat(rows[e.id]?.overtime_hours || '0') || 0,
      }))
      return attendanceApi.bulkDay({ date: logDate, records })
    },
    onSuccess: () => {
      toast.success(`Attendance saved for ${logDate}`)
      invalidateResource(qc, 'attendance')
      refetchRecs()
    },
    onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to save attendance'),
  })

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const v of Object.values(rows)) c[v.status] = (c[v.status] || 0) + 1
    return c
  }, [rows])

  const loading = employeesLoading || recordsLoading

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Log Attendance — All Staff</h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-1">Set attendance status and overtime for all active employees on a single date.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
            <CalendarDays size={16} className="text-[var(--text-muted)]" />
            <input
              type="date"
              value={logDate}
              onChange={e => setLogDate(e.target.value)}
              className="bg-transparent outline-none text-[var(--text-primary)]"
              aria-label="Attendance date"
            />
          </label>
          <button
            onClick={() => saveMut.mutate()}
            disabled={saveMut.isPending || activeEmployees.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 bg-[var(--brand)] text-white rounded-lg hover:opacity-90 text-sm font-medium disabled:opacity-50"
          >
            <Save size={16} /> {saveMut.isPending ? 'Saving…' : 'Save All'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUSES.map(s => (
          <span key={s} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_COLORS[s]}`}>
            {STATUS_LABEL[s]} <span className="tabular-nums">{counts[s] || 0}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--border)]">
          <UserRound size={12} /> {activeEmployees.length} staff
        </span>
      </div>

      <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--text-muted)] border-b border-[var(--border)] bg-[var(--surface-2)]">
                <th className="px-4 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">OT Hours</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[var(--text-muted)]">Loading attendance...</td>
                </tr>
              ) : (activeEmployees as any[]).map((e: any) => {
                const row = rows[e.id] || { status: 'PRESENT', overtime_hours: '0' }
                const hasRec = (existingRecs as any[]).some((r: any) => r.employee_id === e.id)
                return (
                  <tr key={e.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-3)] text-[var(--text-muted)] text-xs font-bold">
                          {(e.name || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium leading-tight text-[var(--text-primary)] truncate">{e.name}</p>
                          <p className="text-xs text-[var(--text-muted)]">{e.employee_code ? `#${e.employee_code}` : ''}</p>
                        </div>
                        {hasRec && <CheckCircle2 size={14} className="text-[var(--success-text)] shrink-0" aria-label="Saved record exists" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{e.department || '—'}</td>
                    <td className="px-4 py-3">
                      <select
                        value={row.status}
                        onChange={ev => setCell(e.id, 'status', ev.target.value)}
                        aria-label={`Status for ${e.name}`}
                        className={`px-2.5 py-1.5 rounded-lg border border-transparent text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${STATUS_COLORS[row.status] || 'bg-[var(--surface-2)] text-[var(--text-muted)]'}`}
                      >
                        {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={row.overtime_hours}
                        onChange={ev => setCell(e.id, 'overtime_hours', ev.target.value)}
                        aria-label={`Overtime hours for ${e.name}`}
                        className="w-24 px-2.5 py-1.5 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]"
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!loading && activeEmployees.length === 0 && (
          <div className="p-4">
            <EmptyState
              bare
              kind="search"
              title="No employees found"
              description="No active employees require attendance logging."
            />
          </div>
        )}
      </div>

      {fixedSalaryEmployees.length > 0 && (
        <p className="text-xs text-[var(--warning-text)]">
          {fixedSalaryEmployees.length} employee(s) on a fixed salary arrangement ({fixedSalaryEmployees.map((e: any) => e.name).join(', ')}) are excluded — attendance is not required for their pay.
        </p>
      )}

      <p className="text-xs text-[var(--text-muted)]">
        Select a date, set each employee's status, then Save All. Employees with a fixed salary arrangement (attendance not required) are excluded.
        Paid Leave counts as worked in salary. Unpaid Leave and Absent reduce the salary base. Saving overwrites existing records for {logDate}.
      </p>
    </div>
  )
}
