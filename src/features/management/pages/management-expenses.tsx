import { useState, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { expensesApi, employeesApi } from '../api/management-api'
import { useAuth } from '../../../context/AuthContext'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, X, Receipt, Fuel } from 'lucide-react'
import { PageHeader } from '../../../components/ui/page-header'
import { FilterBar } from '../../../components/ui/filter-bar'
import { DataTable } from '../../../components/ui/data-table'
import { EmptyState } from '../../../components/ui/empty-state'
import { LoadingSpinner } from '../../../components/ui/loading-spinner'
import { ExportButton } from '../../../components/ui/export-button'
import { Pagination } from '../../../components/ui/pagination'
import { ConfirmDialog } from '../../../components/ui/confirm-dialog'
import { useEnterFlow } from '../../../hooks/use-enter-flow'
import { useEscape } from '../../../hooks/use-escape'
import { todayISO } from '../../../lib/date'
import { useDefaults } from '../../../components/ops'
import { invalidateResource } from '../../../cache/invalidation'
import { Portal } from '../../../components/ui/portal'

const PAGE_SIZE = 20

const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'ONLINE']
const EXPENSE_KINDS = [{ value: 'GENERAL', label: 'General' }, { value: 'FUEL', label: 'Fuel' }] as const
const FUEL_TYPES = ['DIESEL', 'PETROL', 'ELECTRIC', 'OTHER']
const isFuel = (e: any) => (e?.expense_kind || 'GENERAL') === 'FUEL' || (e?.category_name || '').trim().toLowerCase() === 'fuel'

export default function ManagementExpenses() {
 const qc = useQueryClient()
 const defaults = useDefaults()
 const { user } = useAuth()
 const laundryId = (user?.laundry_id as string | null | undefined) || undefined
 const [kind, setKind] = useState<'GENERAL'|'FUEL'>('GENERAL')
 const [showForm, setShowForm] = useState(false)
 const [categoryId, setCategoryId] = useState('')
 const [showNewCategory, setShowNewCategory] = useState(false)
 const [newCategoryName, setNewCategoryName] = useState('')
 const [editing, setEditing] = useState<any>(null)
 const [deleteTarget, setDeleteTarget] = useState<any>(null)
 const [startDate, setStartDate] = useState('')
 const [endDate, setEndDate] = useState('')
 const [catFilter, setCatFilter] = useState('')
 const [kindFilter, setKindFilter] = useState('')
 const [offset, setOffset] = useState(0)
 const limit = PAGE_SIZE
 const flow = useEnterFlow()

 useEffect(() => {
 setOffset(0)
 }, [startDate, endDate, catFilter, kindFilter])

 useEscape(showForm, useCallback(() => { setShowForm(false); setEditing(null) }, []))

 const {
 data: categories = [],
 isError: categoriesError,
 isLoading: categoriesLoading,
 refetch: refetchCategories,
 } = useQuery({
 queryKey: ['mgmt-expense-cats'],
 queryFn: () => expensesApi.categories().then(r => r.data),
 })

 const { data: expensesData = { items: [], total: 0 }, isLoading: _isLoading } = useQuery({
 queryKey: ['mgmt-expenses', startDate, endDate, catFilter, offset, limit],
 queryFn: () => expensesApi.list({ start_date: startDate, end_date: endDate, category_id: catFilter, limit, offset }).then(r => r.data),
 })

 const createCategoryMut = useMutation({
 mutationFn: (name: string) => expensesApi.createCategory({ name }),
 onSuccess: (response: any) => {
 const category = response.data
 qc.setQueryData(['mgmt-expense-cats'], (current: any[] = []) => [
 ...current.filter(c => c.id !== category.id),
 category,
 ])
 setCategoryId(category.id)
 setNewCategoryName('')
 setShowNewCategory(false)
 toast.success('Expense category created')
 },
 onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed to create category'),
 })

 const { data: employees = [] } = useQuery({
 queryKey: ['employees-list', 'fuel'],
 queryFn: () => employeesApi.list('').then(r => r.data as any[]),
 })

 // full-range (not paginated) for accurate fuel + day-average totals
 const { data: rangeExpenses = [] } = useQuery({
 queryKey: ['mgmt-expenses-range', startDate, endDate, catFilter, kindFilter, laundryId],
 queryFn: () => expensesApi.list({ start_date: startDate, end_date: endDate, category_id: catFilter, limit: 500, offset: 0 }).then(r => (r.data.items || []) as any[]),
 })

 const pageExpenses = expensesData.items

 const { data: summary = [] } = useQuery({
 queryKey: ['mgmt-expense-summary', startDate, endDate],
 queryFn: () => expensesApi.summary({ start_date: startDate, end_date: endDate }).then(r => r.data),
 })

 const totalExpenses = summary.reduce((s: number, item: any) => s + (item.total || 0), 0)

 // ── Fuel expenses + summary + day average (per laundry, current range) ──────
 const filtered = rangeExpenses.filter((e: any) => !kindFilter || (e.expense_kind || 'GENERAL') === kindFilter)
 const fuelExpenses = filtered.filter(isFuel)
 const fuelTotal = fuelExpenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0)
 const rangeTotal = filtered.reduce((s: number, e: any) => s + Number(e.amount || 0), 0)
 const countTotal = filtered.length
 // day average: span of days in range, else distinct active days, min 1
 const distinctDays = new Set(filtered.map((e: any) => (e.date || '').slice(0, 10)).filter(Boolean)).size
 let days = distinctDays || 1
 if (startDate && endDate) {
 const a = new Date(startDate).getTime(); const b = new Date(endDate).getTime()
 if (!isNaN(a) && !isNaN(b) && b >= a) days = Math.floor((b - a) / 86400000) + 1
 }
 const dayAverage = rangeTotal / days
 const fuelDayAverage = fuelTotal / days
 const fmtLKR = (n: number) => `LKR ${(Number.isFinite(n) ? n : 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
 const openExpenseForm = (expense: any = null) => {
 setEditing(expense)
 setKind((expense?.expense_kind || 'GENERAL') as 'GENERAL'|'FUEL')
 setCategoryId(expense?.category_id || defaults.get('exp_category') || '')
 setShowNewCategory(false)
 setNewCategoryName('')
 setShowForm(true)
 }

 const createMut = useMutation({
 mutationFn: (data: any) => expensesApi.create(data),
 onSuccess: (_r: any, data: any) => {
 toast.success('Expense added')
 defaults.set('exp_category', data.category_id ?? '')
 defaults.set('exp_method', data.payment_method ?? 'CASH')
 invalidateResource(qc, 'expenses')
 setShowForm(false)
 },
 onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed'),
 })

 const updateMut = useMutation({
 mutationFn: ({ id, data }: any) => expensesApi.update(id, data),
 onSuccess: () => { toast.success('Expense updated'); invalidateResource(qc, 'expenses'); setEditing(null) },
 onError: (e: any) => toast.error(e.response?.data?.detail || 'Failed'),
 })

 const deleteMut = useMutation({
 mutationFn: (id: string) => expensesApi.remove(id),
 onSuccess: () => { toast.success('Expense deleted'); invalidateResource(qc, 'expenses'); setDeleteTarget(null) },
 })

 const expenseColumns = [
 { key: 'date', header: 'Date' },
 { key: 'category_name', header: 'Category', render: (e: any) => <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300">{e.category_name}</span> },
 { key: 'expense_kind', header: 'Type', render: (e: any) => isFuel(e) ? <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-[var(--surface-3)]"><Fuel size={11} aria-hidden />Fuel</span> : <span className="text-xs text-[var(--text-faint)]">General</span> },
 { key: 'taken_by_employee_name', header: 'Taken by', render: (e: any) => <span className="text-xs">{e.taken_by_employee_name || '—'}</span> },
 { key: 'description', header: 'Description' },
 { key: 'amount', header: 'Amount', align: 'right' as const, render: (e: any) => <span className="font-medium">LKR {e.amount.toLocaleString()}</span> },
 { key: 'payment_method', header: 'Payment', render: (e: any) => <span className="text-xs px-2 py-0.5 rounded bg-[var(--surface-3)]">{e.payment_method}</span> },
 { key: 'reference', header: 'Reference', render: (e: any) => <span className="text-[var(--text-faint)]">{e.reference}</span> },
 {
 key: 'actions', header: 'Actions', align: 'center' as const,
 render: (e: any) => (
 <div className="flex items-center justify-center gap-1">
 <button onClick={() => openExpenseForm(e)} className="p-1 hover:bg-[var(--surface-3)] rounded"><Pencil size={14} /></button>
 <button onClick={() => setDeleteTarget(e)} className="p-1 hover:bg-red-100 text-red-500 rounded"><Trash2 size={14} /></button>
 </div>
 ),
 },
 ]

 const exportCols = [
 { key: 'date', label: 'Date' },
 { key: 'category_name', label: 'Category' },
 { key: 'description', label: 'Description' },
 { key: 'amount', label: 'Amount' },
 { key: 'payment_method', label: 'Payment' },
 { key: 'expense_kind', label: 'Type' },
 { key: 'taken_by_employee_name', label: 'Taken by' },
 { key: 'reference', label: 'Reference' },
 ]

 return (
 <div className="space-y-4">
 <PageHeader
 title="Expense Management"
 subtitle={`${expensesData.total} expenses · LKR ${totalExpenses.toLocaleString()} total`}
 actions={
 <>
 <ExportButton data={pageExpenses} filename="expenses" columns={exportCols} />
 <button onClick={() => openExpenseForm()}
 className="flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm">
 <Plus size={16} /> Add Expense
 </button>
 </>
 }
 />

 <FilterBar>
 <div>
 <label className="text-xs text-[var(--text-muted)]">From</label>
 <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="block px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 </div>
 <div>
 <label className="text-xs text-[var(--text-muted)]">To</label>
 <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="block px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 </div>
 <select value={kindFilter} onChange={e => setKindFilter(e.target.value)} className="px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 <option value="">All types</option>
 <option value="GENERAL">General</option>
 <option value="FUEL">Fuel</option>
 </select>
 <select value={catFilter} onChange={e => setCatFilter(e.target.value)} className="px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 <option value="">All Categories</option>
 {categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
 </select>
 {categoriesError && (
 <button type="button" onClick={() => refetchCategories()} className="text-sm text-red-600">
 Could not load categories — retry
 </button>
 )}
 </FilterBar>

 <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
 <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-4">
 <p className="text-sm text-[var(--text-muted)]">Total Expenses</p>
 <p className="text-xl font-bold">LKR {totalExpenses.toLocaleString()}</p>
 <p className="text-xs text-[var(--text-faint)]">{expensesData.total} entries · this laundry</p>
 </div>
 <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-4">
 <p className="text-sm text-[var(--text-muted)]">Day average</p>
 <p className="text-xl font-bold">{fmtLKR(dayAverage)}</p>
 <p className="text-xs text-[var(--text-faint)]">over {days} day{days === 1 ? '' : 's'}</p>
 </div>
 <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-4">
 <p className="inline-flex items-center gap-1.5 text-sm text-[var(--text-muted)]"><Fuel size={14} aria-hidden /> Fuel expenses</p>
 <p className="text-xl font-bold">{fmtLKR(fuelTotal)}</p>
 <p className="text-xs text-[var(--text-faint)]">{fuelExpenses.length} fuel {fuelExpenses.length === 1 ? 'entry' : 'entries'}</p>
 </div>
 <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-4">
 <p className="text-sm text-[var(--text-muted)]">Fuel day average</p>
 <p className="text-xl font-bold">{fmtLKR(fuelDayAverage)}</p>
 <p className="text-xs text-[var(--text-faint)]">per day · this laundry</p>
 </div>
 <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-4">
 <p className="text-sm text-[var(--text-muted)]">Filtered total</p>
 <p className="text-xl font-bold">{fmtLKR(rangeTotal)}</p>
 <p className="text-xs text-[var(--text-faint)]">{countTotal} entries in range</p>
 </div>
 {summary.slice(0, 4).map((s: any, i: number) => (
 <div key={i} className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-4">
 <p className="text-sm text-[var(--text-muted)]">{s.category}</p>
 <p className="text-xl font-bold">LKR {s.total.toLocaleString()}</p>
 <p className="text-xs text-[var(--text-faint)]">{s.count} entries</p>
 </div>
 ))}
 </div>

 {_isLoading ? (
 <LoadingSpinner label="Loading expenses..." className="py-12" />
 ) : (
 <>
 <DataTable
 columns={expenseColumns}
 data={pageExpenses}
 emptyState={<EmptyState icon={<Receipt size={28} />} title="No expenses found" description="No expenses match your filters." />}
 />
 <Pagination total={expensesData.total} limit={limit} offset={offset} onChange={setOffset} className="px-1" />
 </>
 )}

 {showForm && (
 <Portal><div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
 <div className="bg-[var(--surface)] rounded-xl p-6 w-full max-w-md">
 <div className="flex justify-between items-center mb-4">
 <h2 className="text-lg font-semibold">{editing ? 'Edit' : 'Add'} Expense</h2>
 <button onClick={() => { setShowForm(false); setEditing(null) }} aria-label="Close form"><X size={20} /></button>
 </div>
 <form onSubmit={e => {
 e.preventDefault()
 const fd = new FormData(e.currentTarget)
 const data: Record<string, any> = Object.fromEntries(fd)
 data.amount = String(parseFloat(data.amount as string) || 0)
 data.expense_kind = kind
 // person who took fuel money, chosen from employees list
 if (kind === 'FUEL') {
 const empId = (data.taken_by_employee_id as string) || ''
 const emp = employees.find((e: any) => e.id === empId || e._id === empId)
 data.taken_by_employee_id = empId || null
 data.taken_by_employee_name = emp ? (emp.name || emp.full_name || '') : (data.taken_by_employee_name || null)
 data.fuel_quantity = data.fuel_quantity ? String(parseFloat(data.fuel_quantity as string) || 0) : null
 data.fuel_unit_price = data.fuel_unit_price ? String(parseFloat(data.fuel_unit_price as string) || 0) : null
 } else {
 data.taken_by_employee_id = null; data.taken_by_employee_name = null
 data.fuel_type = null; data.fuel_quantity = null; data.fuel_unit_price = null; data.vehicle = null
 }
 if (editing) updateMut.mutate({ id: editing.id, data })
 else createMut.mutate(data)
 }} ref={flow.ref} onKeyDown={flow.handleKeyDown} className="space-y-3">
 <input name="date" type="date" defaultValue={editing?.date || todayISO()} required autoFocus className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 <select name="category_id" value={categoryId} onChange={e => setCategoryId(e.target.value)} required className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 <option value="">Select Category *</option>
 {categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
 </select>
 {categoriesLoading && <p className="text-xs text-[var(--text-muted)]">Loading categories…</p>}
 {categoriesError && (
 <button type="button" onClick={() => refetchCategories()} className="text-xs text-red-600">
 Could not load categories — retry
 </button>
 )}
 {!categoriesLoading && !categoriesError && categories.length === 0 && (
 <p className="text-xs text-red-700">No expense categories yet. Add one below to continue.</p>
 )}
 {showNewCategory ? (
 <div className="flex gap-2">
 <input
 autoFocus
 value={newCategoryName}
 onChange={e => setNewCategoryName(e.target.value)}
 placeholder="New category name"
 aria-label="New expense category name"
 className="flex-1 px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]"
 />
 <button
 type="button"
 disabled={!newCategoryName.trim() || createCategoryMut.isPending}
 onClick={() => createCategoryMut.mutate(newCategoryName.trim())}
 className="px-3 py-2 bg-[var(--surface-3)] rounded-lg text-sm disabled:opacity-50"
 >
 {createCategoryMut.isPending ? 'Saving…' : 'Save'}
 </button>
 <button type="button" onClick={() => setShowNewCategory(false)} aria-label="Cancel category creation" className="p-2 text-[var(--text-muted)]">
 <X size={16} />
 </button>
 </div>
 ) : (
 <button type="button" onClick={() => setShowNewCategory(true)} className="text-sm text-red-600 hover:underline">
 + Create expense category
 </button>
 )}
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-xs text-[var(--text-muted)]">Expense type</label>
 <select name="expense_kind" value={kind} onChange={e => setKind(e.target.value as 'GENERAL'|'FUEL')} className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 {EXPENSE_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
 </select>
 </div>
 <div className="flex items-end text-xs text-[var(--text-muted)]">Laundry: <span className="ml-1 font-medium text-[var(--text-primary)]">{laundryId || 'current laundry'}</span></div>
 </div>
 {kind === 'FUEL' && (
 <div className="space-y-3 rounded-lg border border-[var(--border)] p-3 bg-[var(--surface-2,var(--surface))]">
 <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-text)]"><Fuel size={14} aria-hidden /> Fuel details</p>
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="text-xs text-[var(--text-muted)]">Fuel type</label>
 <select name="fuel_type" defaultValue={editing?.fuel_type || 'DIESEL'} className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 {FUEL_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
 </select>
 </div>
 <div>
 <label className="text-xs text-[var(--text-muted)]">Vehicle</label>
 <input name="vehicle" defaultValue={editing?.vehicle} placeholder="Vehicle / plate" className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 </div>
 <div>
 <label className="text-xs text-[var(--text-muted)]">Quantity (L)</label>
 <input name="fuel_quantity" type="number" step="0.01" min="0" defaultValue={editing?.fuel_quantity} placeholder="0.00" className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 </div>
 <div>
 <label className="text-xs text-[var(--text-muted)]">Unit price</label>
 <input name="fuel_unit_price" type="number" step="0.01" min="0" defaultValue={editing?.fuel_unit_price} placeholder="0.00" className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 </div>
 </div>
 <div>
 <label className="text-xs text-[var(--text-muted)]">Person who took fuel money *</label>
 <select name="taken_by_employee_id" defaultValue={editing?.taken_by_employee_id || ''} required className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 <option value="">Select employee…</option>
 {employees.map((emp: any) => { const id = emp.id || emp._id; return <option key={id} value={id}>{emp.name || emp.full_name || id}</option> })}
 </select>
 {employees.length === 0 && <p className="text-xs text-[var(--text-muted)]">No employees found. Add employees first.</p>}
 </div>
 </div>
 )}
<input name="amount" type="number" step="0.01" defaultValue={editing?.amount} placeholder="Amount *" required className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 <input name="description" defaultValue={editing?.description} placeholder="Description" className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 <div className="grid grid-cols-2 gap-3">
 <select name="payment_method" defaultValue={editing?.payment_method || defaults.get('exp_method') || 'CASH'} className="px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]">
 {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}
 </select>
 <input name="reference" defaultValue={editing?.reference} placeholder="Reference" className="px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 </div>
 <textarea name="notes" defaultValue={editing?.notes} placeholder="Notes" rows={2} className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-sm bg-[var(--surface)] text-[var(--text-primary)]" />
 <div className="flex justify-end gap-2 pt-2">
 <button type="button" onClick={() => { setShowForm(false); setEditing(null) }} className="px-4 py-2 text-sm bg-[var(--surface-3)] rounded-lg">Cancel</button>
 <button type="submit" disabled={createMut.isPending || updateMut.isPending} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed">{createMut.isPending || updateMut.isPending ? 'Saving…' : (editing ? 'Update' : 'Add')}</button>
 </div>
 </form>
 </div>
 </div></Portal>
 )}

 <ConfirmDialog
 open={!!deleteTarget}
 title="Delete Expense"
 message={`Delete this expense (LKR ${deleteTarget?.amount?.toLocaleString() ?? ''})?`}
 confirmLabel="Delete"
 loading={deleteMut.isPending}
 onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
 onCancel={() => setDeleteTarget(null)}
 />
 </div>
 )
}
