import type { BillListParams } from '../../../types/bill'

export type InvoiceFilter = 'all' | 'invoiced' | 'uninvoiced'

export interface BillListFilterState {
  search: string
  dateFrom: string
  dateTo: string
  invoiceFilter: InvoiceFilter
}

/** Maps the invoice tab onto the API's `invoiced` flag (undefined = no filter). */
export function invoicedParam(filter: InvoiceFilter): boolean | undefined {
  if (filter === 'all') return undefined
  return filter === 'invoiced'
}

/** True whenever any list control is narrowing the bills query. */
export function hasActiveBillFilters(state: BillListFilterState): boolean {
  return Boolean(
    state.search || state.dateFrom || state.dateTo || state.invoiceFilter !== 'all',
  )
}

/** Query params for the bills endpoint, derived from the list controls. */
export function billListFilterParams(
  state: BillListFilterState,
): Pick<BillListParams, 'search' | 'date_from' | 'date_to' | 'invoiced'> {
  return {
    search: state.search || undefined,
    date_from: state.dateFrom || undefined,
    date_to: state.dateTo || undefined,
    invoiced: invoicedParam(state.invoiceFilter),
  }
}
