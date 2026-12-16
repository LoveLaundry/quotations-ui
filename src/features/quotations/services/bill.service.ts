import billsApi from '../../../api/bills-api'
import type { QueuedOfflineResponse } from '../../../cache/offline-adapter'
import { idempotencyKey } from '../../../lib/idempotency'
import type { Bill, BillPayload, BillListParams, BillListResponse, UnbilledGatePass } from '../../../types/bill'

async function createBill(payload: BillPayload): Promise<Bill | QueuedOfflineResponse> {
 const key = await idempotencyKey(payload)
 const response = await billsApi.post<Bill | QueuedOfflineResponse>('/bills', payload, {
 headers: { 'X-Idempotency-Key': key },
 })
 return response.data
}

export function isQueuedBillResponse(response: Bill | QueuedOfflineResponse): response is QueuedOfflineResponse {
 return 'queued' in response && response.queued === true
}

export interface ServerInvoice {
 id: string
 invoice_no: string
 client_name: string
 hotel_id?: string | null
 bill_ids: string[]
 bill_count: number
 total_amount: number
 total_paid: number
 total_outstanding: number
 status: string
 payment_status: string
 date_from?: string | null
 date_to?: string | null
 notes?: string | null
 created_at: string
 updated_at: string
}

export interface InvoiceCreatePayload {
 invoice_no?: string
 bill_ids: string[]
 date_from?: string
 date_to?: string
 notes?: string
}

/**
 * Persist a consolidated invoice in bill-service so every portal (including
 * the hotel's) can see it and tag the included bills as invoiced. Re-posting
 * the same invoice number returns the existing record instead of duplicating.
 */
async function createInvoice(payload: InvoiceCreatePayload): Promise<ServerInvoice | QueuedOfflineResponse> {
 const response = await billsApi.post<ServerInvoice | QueuedOfflineResponse>('/invoices', payload)
 return response.data
}

async function getInvoices(params: { client_name?: string; status?: string; payment_status?: string; skip?: number; limit?: number } = {}): Promise<{ items: ServerInvoice[]; total: number }> {
 const response = await billsApi.get<{ items: ServerInvoice[]; total: number }>('/invoices', { params })
 return response.data
}

async function getInvoice(id: string): Promise<ServerInvoice> {
 const response = await billsApi.get<ServerInvoice>(`/invoices/${id}`)
 return response.data
}

export interface ServerInvoicePayment {
 id: string
 bill_id?: string
 amount: number
 payment_date: string
 payment_method?: string | null
 reference?: string | null
 status?: string | null
 reversed_at?: string | null
}

export interface InvoicePaymentPayload {
 amount: number
 payment_method: string
 payment_date: string
 reference?: string
 notes?: string
}

/** Pay an invoice; bill-service pays its bills and re-derives the invoice. */
async function payInvoice(
 id: string,
 payload: InvoicePaymentPayload,
 idempotencyKey?: string,
): Promise<ServerInvoice> {
 const response = await billsApi.post<ServerInvoice>(
  `/invoices/${id}/payments`,
  payload,
  idempotencyKey ? { headers: { 'X-Idempotency-Key': idempotencyKey } } : undefined,
 )
 return response.data
}

/** Receipts recorded against the bills of one invoice. */
async function getInvoicePayments(id: string): Promise<ServerInvoicePayment[]> {
 const response = await billsApi.get<{ items: ServerInvoicePayment[] }>(`/invoices/${id}/payments`)
 return response.data.items ?? []
}

/** Cancel a server invoice so its bills can be invoiced again. */
async function cancelInvoice(id: string): Promise<ServerInvoice> {
 const response = await billsApi.post<ServerInvoice>(`/invoices/${id}/cancel`)
 return response.data
}

export function isQueuedInvoiceResponse(
 response: ServerInvoice | QueuedOfflineResponse,
): response is QueuedOfflineResponse {
 return 'queued' in response && response.queued === true
}

async function getBills(params: BillListParams = {}): Promise<BillListResponse> {
 const response = await billsApi.get<BillListResponse>('/bills', { params })
 return response.data
}

async function getBill(id: string): Promise<Bill> {
 const response = await billsApi.get<Bill>(`/bills/${id}`)
 return response.data
}

async function getUnbilledGatePasses(client_name?: string, hotel_id?: string): Promise<UnbilledGatePass[]> {
 const params = {
 ...(client_name ? { client_name } : {}),
 ...(hotel_id ? { hotel_id } : {}),
 }
 const response = await billsApi.get<UnbilledGatePass[]>('/bills/unbilled-gatepasses', { params })
 return response.data
}

async function deleteBill(id: string): Promise<{ message: string }> {
 const response = await billsApi.delete<{ message: string }>(`/bills/${id}`)
 return response.data
}

async function editBill(id: string, payload: Partial<BillPayload>): Promise<Bill> {
 const response = await billsApi.patch<Bill>(`/bills/${id}`, payload)
 return response.data
}

export const billService = { createBill, getBills, getBill, getUnbilledGatePasses, deleteBill, editBill, createInvoice, getInvoices, getInvoice, payInvoice, cancelInvoice, getInvoicePayments }