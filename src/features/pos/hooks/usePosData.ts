import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { posService } from '../services/pos.service'
import { shopBillKeys } from '../../shop-bills/hooks/useShopBills'
import type { ShopBillCreate, ShopBillPayment } from '../../../types/shop-bill'

export const posKeys = {
 all: ['pos'] as const,
 customers: (search: string) => [...posKeys.all, 'customers', search] as const,
 items: () => [...posKeys.all, 'items'] as const,
 rates: (customerId: string) => [...posKeys.all, 'rates', customerId] as const,
 quotations: () => [...posKeys.all, 'quotations'] as const,
 bills: () => [...posKeys.all, 'bills'] as const,
 paymentHistory: (id: string) => [...posKeys.all, 'payments', id] as const,
}

export function usePosCustomers(search: string) {
 return useQuery({
 queryKey: posKeys.customers(search),
 queryFn: () => posService.customers(search),
 staleTime: 15_000,
 })
}

export function usePosItems() {
 return useQuery({
 queryKey: posKeys.items(),
 queryFn: () => posService.items(),
 staleTime: 60_000,
 })
}

export function usePosCustomerRates(customerId?: string) {
 return useQuery({
 queryKey: posKeys.rates(customerId ?? ''),
 queryFn: () => posService.customerRates(customerId ?? ''),
 enabled: Boolean(customerId),
 staleTime: 60_000,
 })
}

export function usePosQuotations() {
 return useQuery({
 queryKey: posKeys.quotations(),
 queryFn: () => posService.quotations(),
 staleTime: 30_000,
 })
}

export function usePosEntities() {
 return useQuery({
 queryKey: [...posKeys.all, 'entities'],
 queryFn: () => posService.portalEntities(),
 staleTime: 60_000,
 })
}

export function usePosLinkQuotationEntity() {
 const qc = useQueryClient()
 return useMutation({
 mutationFn: ({ quotationId, kind, entityId }: { quotationId: string; kind: 'hotel' | 'shop'; entityId: string | null }) =>
 kind === 'hotel'
 ? posService.linkQuotationHotel(quotationId, entityId)
 : posService.linkQuotationShop(quotationId, entityId),
 onSuccess: () => {
 qc.invalidateQueries({ queryKey: posKeys.quotations() })
 toast.success('Quotation entity link saved')
 },
 onError: (error: Error) => toast.error(error.message || 'Could not link the quotation entity'),
 })
}

export function usePosBills() {
 return useQuery({
 queryKey: posKeys.bills(),
 queryFn: () => posService.bills(),
 staleTime: 10_000,
 })
}

export function usePosPaymentHistory(billId?: string) {
 return useQuery({
 queryKey: posKeys.paymentHistory(billId ?? ''),
 queryFn: () => posService.paymentHistory(billId ?? ''),
 enabled: Boolean(billId),
 })
}

export function usePosCreateCatalogItem() {
 const qc = useQueryClient()
 return useMutation({
 mutationFn: (payload: Record<string, unknown>) => posService.createCatalogItem(payload),
 onSuccess: () => {
 qc.invalidateQueries({ queryKey: posKeys.items() })
 toast.success('Item added to catalogue')
 },
 onError: (error: Error) => toast.error(error.message || 'Could not add item to catalogue'),
 })
}

export function usePosCreateCustomer() {
 const qc = useQueryClient()
 return useMutation({
 mutationFn: (payload: Record<string, unknown>) => posService.createCustomer(payload),
 onSuccess: () => {
 qc.invalidateQueries({ queryKey: [...posKeys.all, 'customers'] })
 toast.success('Customer registered')
 },
 onError: (error: Error) => toast.error(error.message || 'Could not register customer'),
 })
}

export function usePosCreateBill() {
 const qc = useQueryClient()
 return useMutation({
 mutationFn: ({ payload, key }: { payload: ShopBillCreate; key: string }) =>
 posService.createBill(payload, key),
 onSuccess: () => {
 // Broad invalidation: bills, payment history, collections meta and customer
 // rates all derive from the same documents — a narrow invalidate leaves the
 // attention board and collection panel showing stale rows.
 qc.invalidateQueries({ queryKey: posKeys.all })
 qc.invalidateQueries({ queryKey: shopBillKeys.all })
 toast.success('Order saved')
 },
 onError: (error: Error) => toast.error(error.message || 'Could not save order'),
 })
}

export function usePosUpdateBill() {
 const qc = useQueryClient()
 return useMutation({
 mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
 posService.updateBill(id, payload),
 onSuccess: () => {
 qc.invalidateQueries({ queryKey: posKeys.all })
 qc.invalidateQueries({ queryKey: shopBillKeys.all })
 },
 onError: (error: Error) => toast.error(error.message || 'Could not update order'),
 })
}

export function usePosRecordPayment() {
 const qc = useQueryClient()
 return useMutation({
 mutationFn: ({
 id,
 payload,
 key,
 }: {
 id: string
 payload: ShopBillPayment
 key: string
 }) => posService.recordPayment(id, payload, key),
 onSuccess: () => {
 qc.invalidateQueries({ queryKey: posKeys.all })
 qc.invalidateQueries({ queryKey: shopBillKeys.all })
 toast.success('Payment recorded')
 },
 onError: (error: Error) => toast.error(error.message || 'Could not record payment'),
 })
}
