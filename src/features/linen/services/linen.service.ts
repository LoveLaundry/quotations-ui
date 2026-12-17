import billsApi from '../../../api/bills-api'
import type { QueuedOfflineResponse } from '../../../cache/offline-adapter'
import { getStoredUser, getSupportSession } from '../../../lib/auth-token'
import { assertScanActionAllowed } from '../../../lib/scan-access'
import type { User } from '../../../types/auth'
import type {
 Linen,
 LinenListResponse,
 LinenEventListResponse,
 LinenHandoffListResponse,
 LinenHandoffParams,
 LinenStats,
 LinenListParams,
 LinenBulkCreate,
 LinenScanAction,
 LinenTagGenerate,
 LinenTransitionList,
 LinenBulkScanResult,
 LinenMissingInCycleResponse,
} from '../../../types/linen'

function assertScanAction(action: string): void {
 assertScanActionAllowed(getStoredUser<User>(), action, getSupportSession())
}

async function listLinens(params: LinenListParams = {}): Promise<LinenListResponse> {
 const response = await billsApi.get<LinenListResponse>('/linens', { params })
 return response.data
}

async function getLinen(docId: string): Promise<Linen> {
 const response = await billsApi.get<Linen>(`/linens/${docId}`)
 return response.data
}

async function getLinenByCode(code: string): Promise<Linen> {
 const response = await billsApi.get<Linen>(`/linens/by-code/${code}`)
 return response.data
}

/** Non-mutating proof that a QR belongs to the signed-in laundry. */
async function verifyLinenCode(code: string): Promise<Linen> {
 const response = await billsApi.get<Linen>(`/linens/verify/${encodeURIComponent(code)}`)
 return response.data
}

async function getMissingInCycle(days: number, limit = 200): Promise<LinenMissingInCycleResponse> {
 const response = await billsApi.get<LinenMissingInCycleResponse>('/linens/missing-in-cycle', {
 params: { days, limit },
 })
 return response.data
}

async function createLinenBulk(payload: LinenBulkCreate): Promise<{ items: Linen[]; count: number }> {
 const response = await billsApi.post<{ items: Linen[]; count: number }>('/linens/bulk', payload)
 return response.data
}

export interface LinenTagGenerateResult {
 items: Linen[]
 count: number
}

async function generateTags(payload: LinenTagGenerate): Promise<LinenTagGenerateResult | QueuedOfflineResponse> {
 const response = await billsApi.post<LinenTagGenerateResult | QueuedOfflineResponse>('/linens/generate-tags', payload)
 return response.data
}

/** True when the offline outbox accepted the write instead of the server. */
export function isQueuedTagResponse(
 response: LinenTagGenerateResult | QueuedOfflineResponse,
): response is QueuedOfflineResponse {
 return 'queued' in response && response.queued === true
}

async function scanLinen(docId: string, payload: LinenScanAction): Promise<Linen> {
 assertScanAction(payload.action)
 const response = await billsApi.post<Linen>(`/linens/${docId}/scan`, payload)
 return response.data
}

async function bulkScan(codes: string[], action: string, location?: string): Promise<LinenBulkScanResult> {
 assertScanAction(action)
 const response = await billsApi.post<LinenBulkScanResult>('/linens/bulk-scan', codes, { params: { action, location } })
 return response.data
}

async function getTransitions(): Promise<LinenTransitionList> {
 const response = await billsApi.get<LinenTransitionList>('/linens/transitions')
 return response.data
}

async function getLinenEvents(docId: string, params: { skip?: number; limit?: number } = {}): Promise<LinenEventListResponse> {
 const response = await billsApi.get<LinenEventListResponse>(`/linens/${docId}/events`, { params })
 return response.data
}

/** Linens scanned against one gate pass or delivery (staff view). */
async function getLinenHandoffs(params: LinenHandoffParams): Promise<LinenHandoffListResponse> {
 const response = await billsApi.get<LinenHandoffListResponse>('/linens/handoffs', { params })
 return response.data
}

async function getLinenStats(): Promise<LinenStats> {
 const response = await billsApi.get<LinenStats>('/linens/stats/summary')
 return response.data
}

async function deleteLinen(docId: string): Promise<void> {
 await billsApi.delete(`/linens/${docId}`)
}

export const linenService = {
 listLinens,
 getLinen,
 getLinenByCode,
 verifyLinenCode,
 getMissingInCycle,
 createLinenBulk,
 generateTags,
 scanLinen,
 bulkScan,
 getTransitions,
 getLinenEvents,
 getLinenHandoffs,
 getLinenStats,
 deleteLinen,
}
