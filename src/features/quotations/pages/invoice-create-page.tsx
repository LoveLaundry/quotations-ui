import { useMemo, useRef, useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer, Calendar, FileText, CheckSquare, Square, Save, CheckCircle2, AlertTriangle, RefreshCw, Search, Eye } from 'lucide-react'
import { useReactToPrint } from 'react-to-print'
import { toast } from 'sonner'
import { useBills } from '../hooks/useBills'
import { billService, isQueuedInvoiceResponse } from '../services/bill.service'
import { describeApiError } from '../../../lib/api-error'
import { Card, CardContent } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { Badge } from '../../../components/ui/badge'
import { BillStatusBadge } from '../../../components/ui/bill-status-badge'
import { PrintTarget } from '../../../components/ui/print-target'
import {
 Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../../components/ui/dialog'
import { EmptyState } from '../../../components/ui/empty-state'
import { ErrorState } from '../../../components/ui/error-state'
import { Skeleton } from '../../../components/ui/skeleton'
import { PageHeader } from '../../../components/ui/page-header'
import { Notice } from '../../../components/ui/notice'
import { formatDate } from '../../../lib/utils'
import { applyServerInvoice, listAllConsolidatedInvoices, recordFromBills, saveConsolidatedInvoice, type ConsolidatedInvoiceRecord } from '../../../lib/consolidated-invoices'
import { ConsolidatedInvoiceTemplate } from '../components/consolidated-invoice-template'
import type { Bill } from '../../../types/bill'
import { startOfMonthISO, todayISO } from '../../../lib/time'
import { customersApi } from '../../management/api/management-api'
import { SignatureUploadDialog } from '../../../components/ui/signature-upload-dialog'
import { usePrintPrefixChoice } from '../../../lib/use-print-prefix-choice'

interface InvoiceBankDetails {
 bankName: string
 branch: string
 accountName: string
 accountNumber: string
}

interface CustomerAddressEntry {
 name: string
 address?: string | null
}

function defaultThisMonthRange() {
 return { from: startOfMonthISO(), to: todayISO() }
}

function isUnpaid(b: Bill): boolean {
 const st = (b.payment_status || '').toUpperCase()
 if (st === 'PAID' || st === 'CANCELLED') return false
 const outstanding = b.outstanding_amount ?? (b.grand_total ?? b.total_amount) ?? 0
 if (st === 'PENDING' || st === 'PARTIALLY_PAID') return true
 return outstanding > 0
}

export default function InvoiceCreatePage() {
 const init = defaultThisMonthRange()
 const [searchParams] = useSearchParams()
 const billIdsParam = searchParams.get('bill_ids')
 const requestedBillIds = useMemo(
 () => new Set((billIdsParam ?? '').split(',').filter(Boolean)),
 [billIdsParam],
 )
 const clientName = searchParams.get('client_name') || undefined
 const [dateFrom, setDateFrom] = useState(searchParams.get('date_from') ?? init.from)
 const [dateTo, setDateTo] = useState(searchParams.get('date_to') ?? init.to)
 const [printDialogOpen, setPrintDialogOpen] = useState(false)
 const [previewOpen, setPreviewOpen] = useState(false)
 const [managerSignature, setManagerSignature] = useState('')
 const [bankDetails, setBankDetails] = useState<InvoiceBankDetails>({
 bankName: '',
 branch: '',
 accountName: '',
 accountNumber: '',
 })
 const [pendingBankDetails, setPendingBankDetails] = useState<InvoiceBankDetails>(bankDetails)
 const [includePaymentDetails, setIncludePaymentDetails] = useState(true)
 const [selected, setSelected] = useState<Set<string>>(new Set())
 const { data, isLoading, isError, error } = useBills({
 client_name: clientName,
 gate_pass_date_from: dateFrom || undefined,
 gate_pass_date_to: dateTo || undefined,
 limit: 1000,
 })

 const unpaid = useMemo(() => (data?.items ?? []).filter(isUnpaid), [data])
 const [savedCount] = useState(() => listAllConsolidatedInvoices().length)
 const nowStr = todayISO().replace(/-/g, '')
 const invoiceNo = `INV-${nowStr}-${String(savedCount + 1).padStart(4, '0')}`
 // One identity per generated invoice: saving and then printing must update the
 // same record, not create a second one with a new id.
 const invoiceIdentity = useMemo(
 () => ({ id: `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString() }),
 [],
 )
 const [savedAt, setSavedAt] = useState<string | null>(null)
 const [billQuery, setBillQuery] = useState('')
 const [visibleBills, setVisibleBills] = useState(60)
 const [localSaved, setLocalSaved] = useState<boolean | null>(null)
 const lastRecordRef = useRef<ConsolidatedInvoiceRecord | null>(null)
 const [serverState, setServerState] = useState<{
  status: 'idle' | 'saving' | 'queued' | 'saved' | 'error'
  message?: string
 }>({ status: 'idle' })

 // Default all unpaid bills as selected whenever the list changes
 useEffect(() => {
 setSelected(prev => {
 if (billIdsParam) {
 return new Set(unpaid.filter(b => requestedBillIds.has(b.id)).map(b => b.id))
 }
 const set = new Set(unpaid.map(b => b.id))
 prev.forEach(id => {
 if (unpaid.some(b => b.id === id)) set.add(id)
 })
 return set
 })
 }, [unpaid, billIdsParam, requestedBillIds])

 const chosen = useMemo(() => unpaid.filter(b => selected.has(b.id)), [unpaid, selected])
 const chosenClientNames = useMemo(
 () => [...new Set(chosen.map((bill) => bill.client_name))],
 [chosen],
 )
 const addressClientName = clientName ?? (chosenClientNames.length === 1 ? chosenClientNames[0] : undefined)
 const {
 data: clientAddress = '',
 isLoading: isClientAddressLoading,
 isError: isClientAddressError,
 error: clientAddressError,
 } = useQuery({
 queryKey: ['invoice-customer-address', addressClientName ?? ''],
 queryFn: async () => {
 if (!addressClientName) return ''
 const response = await customersApi.list(addressClientName, 100, 0)
 const customers: CustomerAddressEntry[] = response.data.items
 return customers.find((customer) => customer.name.trim().toLowerCase() === addressClientName.trim().toLowerCase())?.address ?? ''
 },
 enabled: Boolean(addressClientName),
 })
 const totalOutstanding = chosen.reduce((s, b) => s + (b.outstanding_amount ?? (b.grand_total ?? b.total_amount) ?? 0), 0)

 // A hotel can have years of unpaid bills: filter before rendering, and only
 // mount a window of cards instead of a thousand of them.
 const matchingBills = useMemo(() => {
  const query = billQuery.trim().toLowerCase()
  if (!query) return unpaid
  return unpaid.filter((bill) =>
   [
    bill.id,
    bill.client_name,
    bill.manual_bill_number,
    bill.payment_status,
    String(bill.grand_total ?? bill.total_amount ?? ''),
    bill.created_at,
   ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(query)),
  )
 }, [unpaid, billQuery])
 const shownBills = matchingBills.slice(0, visibleBills)

 const allSelected = matchingBills.length > 0 && matchingBills.every((bill) => selected.has(bill.id))

 const toggleAll = () => {
 setSelected((previous) => {
  const next = new Set(previous)
  if (allSelected) matchingBills.forEach((bill) => next.delete(bill.id))
  else matchingBills.forEach((bill) => next.add(bill.id))
  return next
 })
 }
 const toggleOne = (id: string) => {
 setSelected(prev => {
 const s = new Set(prev)
 if (s.has(id)) s.delete(id)
 else s.add(id)
 return s
 })
 }

 const printRef = useRef<HTMLDivElement>(null)
 const handlePrint = useReactToPrint({
 contentRef: printRef,
 documentTitle: `Consolidated-Invoice-${dateFrom}-${dateTo}`,
 })
 const [includePrefix, setIncludePrefix] = useState(true)
 const { choose: choosePrefix, dialog: prefixDialog } = usePrintPrefixChoice()
 const signatureSlots = useMemo(
 () => [{ id: 'manager', label: 'Laundry manager signature', value: managerSignature }],
 [managerSignature],
 )
 /**
  * Save the invoice locally (for instant reprint) and in bill-service (so the
  * hotel portal can tag its bills as invoiced). Values are passed explicitly
  * because state setters have not committed yet when printing starts.
  */
 const syncInvoiceToServer = () => {
  setServerState({ status: 'saving' })
  return billService
   .createInvoice({
    invoice_no: invoiceNo,
    bill_ids: chosen.map((bill) => bill.id),
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    notes: `Consolidated invoice ${invoiceNo}`,
   })
   .then((server) => {
    if (isQueuedInvoiceResponse(server)) {
     setServerState({ status: 'queued', message: 'queued until the connection returns' })
     toast.info('Invoice queued for sync - it will reach the server when the connection returns.')
     return server
    }
    setServerState({ status: 'saved' })
    // Keep the server identity with the local record so the detail page can
    // record payments against this exact invoice and the list does not show
    // the invoice twice when the server had to renumber a colliding number.
    if (lastRecordRef.current) {
     const syncedRecord = applyServerInvoice(lastRecordRef.current, server)
     lastRecordRef.current = syncedRecord
     saveConsolidatedInvoice(syncedRecord)
    }
    toast.success(`Invoice ${server.invoice_no} saved.`)
    return server
   })
   .catch((cause: unknown) => {
    const message = describeApiError(cause)
    setServerState({ status: 'error', message })
    toast.warning(`Could not save the invoice on the server: ${message}`)
    return null
   })
 }
 const persistInvoice = (opts: { signature: string; prefix: boolean; details?: InvoiceBankDetails }) => {
  const record = recordFromBills({
   id: invoiceIdentity.id,
   createdAt: invoiceIdentity.createdAt,
   dateFrom,
   dateTo,
   invoiceNo,
   bills: chosen,
   clientAddress,
   managerSignature: opts.signature,
   includePrefix: opts.prefix,
   includePaymentDetails,
   bankDetails: includePaymentDetails ? opts.details : undefined,
  })
  lastRecordRef.current = record
  const kept = saveConsolidatedInvoice(record)
  setLocalSaved(kept)
  setSavedAt(new Date().toISOString())
  return syncInvoiceToServer()
 }
 const saveInvoice = () => {
  if (chosen.length === 0) return
  void persistInvoice({ signature: managerSignature, prefix: includePrefix, details: bankDetails })
 }
 const confirmPrint = (signatures: Record<string, string>) => {
  const details: InvoiceBankDetails = {
   bankName: pendingBankDetails.bankName.trim(),
   branch: pendingBankDetails.branch.trim(),
   accountName: pendingBankDetails.accountName.trim(),
   accountNumber: pendingBankDetails.accountNumber.trim(),
  }
  if (includePaymentDetails && Object.values(details).some((value) => !value)) {
   toast.error('Complete all bank details before printing.')
   return
  }
  if (!signatures.manager) {
   toast.error('Upload the laundry manager signature before printing.')
   return
  }
  setManagerSignature(signatures.manager)
  if (includePaymentDetails) setBankDetails(details)
  setPrintDialogOpen(false)
  void choosePrefix().then((choice: boolean | null) => {
   if (choice === null) return
   setIncludePrefix(choice)
   void persistInvoice({ signature: signatures.manager, prefix: choice, details })
   window.setTimeout(() => handlePrint(), 180)
  })
 }

 return (
 <div className="space-y-5 pb-10">
 <div className="print:hidden">
 <PageHeader
 title="Consolidated Invoice"
 subtitle={`${invoiceNo} · Select unpaid bills and generate one professional invoice document.`}
 breadcrumb={[
 { label: 'Dashboard', href: '/' },
 { label: 'Invoices', href: '/invoices' },
 { label: 'New Consolidated Invoice' },
 ]}
 actions={
 <div className="flex shrink-0 items-center gap-2">
 <Button
 variant="secondary"
 onClick={() => setPreviewOpen(true)}
 disabled={chosen.length === 0}
 title={chosen.length === 0 ? 'Select at least one bill first' : 'Preview the invoice document'}
 >
 <Eye className="h-4 w-4 mr-2" /> Preview
 </Button>
 <Button
 variant="secondary"
 onClick={() => saveInvoice()}
 disabled={chosen.length === 0}
 title={chosen.length === 0 ? 'Select at least one bill first' : 'Save this invoice without printing'}
 >
 <Save className="h-4 w-4 mr-2" /> {savedAt ? 'Saved' : 'Save Invoice'}
 </Button>
 <Button
 onClick={() => {
 setPendingBankDetails(bankDetails)
 setPrintDialogOpen(true)
 }}
 disabled={chosen.length === 0 || isClientAddressLoading}
 title={chosen.length === 0 ? 'Select at least one bill first' : 'Prepare and print the invoice'}
 >
 <Printer className="h-4 w-4 mr-2" /> Print Invoice
 </Button>
 </div>
 }
 />
 </div>

 {savedAt ? (
 <div
 className={`print:hidden flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-[12px] ${
 serverState.status === 'error' || serverState.status === 'queued'
 ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]'
 : 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success-text)]'
 }`}
 role="status"
 >
 {serverState.status === 'error' || serverState.status === 'queued' ? (
 <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
 ) : serverState.status === 'saved' ? (
 <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
 ) : (
 <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
 )}
 <span className="min-w-0">
 <strong>Invoice {invoiceNo}</strong>{' '}
 {localSaved === false ? 'could not be kept in this browser (storage unavailable)' : 'saved in this browser'}
 {serverState.status === 'saving'
 ? ' · syncing to the server…'
 : serverState.status === 'saved'
 ? ' · saved on the server'
 : serverState.status === 'queued'
 ? ` · ${serverState.message}`
 : serverState.status === 'error'
 ? ` · server sync failed: ${serverState.message}`
 : ''}
 </span>
 {serverState.status === 'error' ? (
 <button
 type="button"
 className="ml-auto inline-flex items-center gap-1 rounded border border-current px-2 py-0.5 font-semibold"
 onClick={() => void syncInvoiceToServer()}
 >
 <RefreshCw className="h-3 w-3" aria-hidden /> Retry sync
 </button>
 ) : null}
 </div>
 ) : null}

 {isClientAddressError && (
 <div className="print:hidden">
 <Notice tone="warning" title="Customer address could not be loaded">
 {clientAddressError instanceof Error ? clientAddressError.message : 'The invoice can still be printed, but its address may be missing.'}
 </Notice>
 </div>
 )}

 {/* Date range */}
 <Card className="print:hidden">
 <CardContent className="pt-6">
 <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
 <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
 <label className="flex flex-col gap-1">
 <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>From</span>
 <div className="relative">
 <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
 <input
 type="date"
 value={dateFrom}
 onChange={e => setDateFrom(e.target.value)}
 className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10"
 />
 </div>
 </label>
 <label className="flex flex-col gap-1">
 <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>To</span>
 <input
 type="date"
 value={dateTo}
 onChange={e => setDateTo(e.target.value)}
 className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10"
 />
 </label>
 </div>

 {unpaid.length > 0 && (
 <button
 type="button"
 onClick={toggleAll}
 className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] transition cursor-pointer"
 >
 {allSelected ? <CheckSquare className="h-4 w-4 text-[var(--danger-text)]" /> : <Square className="h-4 w-4" />}
 {allSelected ? 'Deselect all' : 'Select all'}
 </button>
 )}
 </div>
 </CardContent>
 </Card>

 {/* Unpaid bills selection */}
 <div className="print:hidden">
 {isLoading ? (
 <div className="grid gap-3 sm:grid-cols-2">
 {Array.from({ length: 4 }).map((_, i) => (
 <Skeleton key={i} className="h-24" />
 ))}
 </div>
 ) : isError ? (
 <ErrorState description={error instanceof Error ? error.message : 'Unable to load bills'} />
 ) : unpaid.length === 0 ? (
 <EmptyState
 title="No unpaid bills in this period"
 description="Try widening the date range, or create a bill from an existing quotation."
 action={
 <Link to="/bills/new">
 <Button variant="secondary"><FileText className="h-4 w-4 mr-2" /> New Bill</Button>
 </Link>
 }
 />
 ) : (
 <div className="space-y-2">
 <div className="flex flex-wrap items-center justify-between gap-2 px-1">
 <p className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
 {unpaid.length} unpaid bill{unpaid.length === 1 ? '' : 's'} in range
 {matchingBills.length !== unpaid.length ? ` · ${matchingBills.length} matching` : ''}
 </p>
 <p className="text-[13px]" style={{ color: 'var(--text-faint)' }}>
 <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{chosen.length}</span> selected · Outstanding{' '}
 <span className="font-bold text-[var(--danger-text)]">LKR {totalOutstanding.toFixed(2)}</span>
 </p>
 </div>

 <label className="relative block">
 <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-faint)]" />
 <input
 type="search"
 value={billQuery}
 onChange={(event) => {
 setBillQuery(event.target.value)
 setVisibleBills(60)
 }}
 placeholder="Filter bills by number, customer, status or amount…"
 aria-label="Filter unpaid bills"
 className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10"
 />
 </label>

 <div className="grid gap-3 sm:grid-cols-2">
 {shownBills.map(bill => {
 const checked = selected.has(bill.id)
 const outstanding = bill.outstanding_amount ?? (bill.grand_total ?? bill.total_amount) ?? 0
 return (
 <button
 key={bill.id}
 type="button"
 onClick={() => toggleOne(bill.id)}
 className={`flex flex-col gap-2 rounded-xl border border-[var(--border)] p-4 text-left transition-all cursor-pointer ${
 checked
 ? 'border-[var(--danger)] bg-[color-mix(in_srgb,var(--red-600)_6%,var(--surface))] shadow-sm'
 : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
 }`}
 >
 <div className="flex items-start justify-between gap-2">
 <div className="flex items-center gap-2.5 min-w-0">
 {checked
 ? <CheckSquare className="h-5 w-5 shrink-0 text-[var(--danger-text)]" />
 : <Square className="h-5 w-5 shrink-0 text-[var(--text-faint)]" />}
 <div className="min-w-0">
 <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
 {bill.client_name}
 </p>
 <p className="text-[11px] text-[var(--text-faint)] truncate">
 {bill.id.slice(0, 10).toUpperCase()} · {formatDate(bill.created_at)}
 </p>
 </div>
 </div>
 <BillStatusBadge status={bill.payment_status} />
 </div>
 <div className="flex items-center justify-between border-t pt-2" style={{ borderColor: 'var(--border)' }}>
 <Badge variant="secondary">{bill.total_quantity} items</Badge>
 <span className="text-[13px] font-bold text-[var(--danger-text)]">LKR {outstanding.toFixed(2)}</span>
 </div>
 </button>
 )
 })}
 </div>
 {matchingBills.length > shownBills.length ? (
 <div className="flex justify-center pt-1">
 <Button variant="secondary" onClick={() => setVisibleBills((count) => count + 60)}>
 Show {Math.min(60, matchingBills.length - shownBills.length)} more bills
 </Button>
 </div>
 ) : null}
 </div>
 )}
 </div>

 {/* Hidden Print Template */}
 <PrintTarget>
       <ConsolidatedInvoiceTemplate
        ref={printRef}
        bills={chosen}
        dateFrom={dateFrom}
        dateTo={dateTo}
        invoiceNo={invoiceNo}
        clientAddress={clientAddress}
        managerSignature={managerSignature}
        includePrefix={includePrefix}
        includePaymentDetails={includePaymentDetails}
        bankDetails={includePaymentDetails ? bankDetails : undefined}
      />
 </PrintTarget>

 {/* On-screen preview of the same document the hidden PrintTarget prints.
     The print source stays the hidden target above. */}
 <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
 <DialogContent size="xl" className="print:hidden">
 <DialogHeader>
 <DialogTitle>Invoice preview</DialogTitle>
 <DialogDescription>
 {invoiceNo} · {chosen.length} bill{chosen.length === 1 ? '' : 's'} · This is the document that will be printed.
 </DialogDescription>
 </DialogHeader>
 {/* A4 is wider than a phone: keep the sheet at its real width and let the
 body scroll in both directions instead of squeezing it unreadable. */}
 <DialogBody className="overflow-auto bg-[var(--surface-2)]">
 <div className="mx-auto w-max min-w-full">
 <ConsolidatedInvoiceTemplate
 bills={chosen}
 dateFrom={dateFrom}
 dateTo={dateTo}
 invoiceNo={invoiceNo}
 clientAddress={clientAddress}
 managerSignature={managerSignature}
 includePrefix={includePrefix}
 includePaymentDetails={includePaymentDetails}
 bankDetails={includePaymentDetails ? bankDetails : undefined}
 />
 </div>
 </DialogBody>
 <DialogFooter>
 <Button variant="secondary" onClick={() => setPreviewOpen(false)}>Close</Button>
 </DialogFooter>
 </DialogContent>
 </Dialog>

 <SignatureUploadDialog
 open={printDialogOpen}
 slots={signatureSlots}
 onClose={() => setPrintDialogOpen(false)}
 onConfirm={confirmPrint}
 title="Prepare invoice for printing"
 description="Upload the laundry manager's PNG signature. Payment details are optional — if you don't include them, the invoice will be printed as a cash invoice."
 confirmLabel="Print invoice"
 >
       <div className="space-y-3">
        <label className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-3 cursor-pointer">
          <input
            type="checkbox"
            checked={includePaymentDetails}
            onChange={(e) => setIncludePaymentDetails(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[var(--border)]"
          />
          <div>
            <p className="text-[12px] font-semibold text-[var(--text-primary)]">Include payment details</p>
            <p className="text-[11.5px] text-[var(--text-muted)]">
              Optional. If unchecked, the invoice will be printed as a <strong>Cash Invoice</strong> (no bank transfer details).
            </p>
          </div>
        </label>

        {includePaymentDetails && (
          <>
            <div>
              <p className="text-[12px] font-semibold text-[var(--text-primary)]">Bank details to print</p>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                All four values are required. They are used for this invoice only and are not saved.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ['bankName', 'Bank name'],
                ['branch', 'Branch'],
                ['accountName', 'Account name'],
                ['accountNumber', 'Account number'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex min-w-0 flex-col gap-1">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">{label}</span>
                  <input
                    required={includePaymentDetails}
                    value={pendingBankDetails[key]}
                    onChange={(event) =>
                      setPendingBankDetails((current) => ({
                        ...current,
                        [key]: event.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--danger)] focus:ring-2 focus:ring-[var(--danger)]/10"
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </div>
 </SignatureUploadDialog>

 {prefixDialog}
 </div>
 )
}
