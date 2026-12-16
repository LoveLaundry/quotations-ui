import billsApi from '../../../api/bills-api'

/** A hotel query about a bill or an invoice, as the laundry sees it. */
export interface Dispute {
  id: string
  bill_id?: string | null
  manual_bill_number?: string | null
  invoice_id?: string | null
  invoice_no?: string | null
  client_name?: string | null
  reason: string
  details?: string | null
  amount?: number | null
  status: string
  resolution_note?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface DisputeListParams {
  status?: string
  client_name?: string
  q?: string
  skip?: number
  limit?: number
}

async function list(params: DisputeListParams = {}): Promise<{ total: number; items: Dispute[] }> {
  const response = await billsApi.get<{ total: number; items: Dispute[] }>('/disputes', { params })
  return response.data
}

async function resolve(
  id: string,
  payload: { status: string; resolution_note?: string },
): Promise<Dispute> {
  const response = await billsApi.post<Dispute>(`/disputes/${id}/resolve`, payload)
  return response.data
}

export const disputeService = { list, resolve }
