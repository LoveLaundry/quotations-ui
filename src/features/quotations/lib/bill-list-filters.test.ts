import { describe, expect, it } from 'vitest'
import {
  billListFilterParams,
  hasActiveBillFilters,
  invoicedParam,
} from './bill-list-filters'

const noFilters = { search: '', dateFrom: '', dateTo: '', invoiceFilter: 'all' as const }

describe('invoice filter', () => {
  it('sends no invoiced flag for the All tab', () => {
    expect(invoicedParam('all')).toBeUndefined()
  })

  it('asks the server for bills inside an invoice for Invoiced', () => {
    expect(invoicedParam('invoiced')).toBe(true)
  })

  it('asks the server for bills outside an invoice for Not invoiced', () => {
    expect(invoicedParam('uninvoiced')).toBe(false)
  })
})

describe('billListFilterParams', () => {
  it('carries the invoice tab into the request instead of dropping it', () => {
    expect(billListFilterParams({ ...noFilters, invoiceFilter: 'uninvoiced' })).toEqual({
      search: undefined,
      date_from: undefined,
      date_to: undefined,
      invoiced: false,
    })
  })

  it('keeps search and dates alongside the invoice tab', () => {
    expect(
      billListFilterParams({
        search: 'Kingsbury',
        dateFrom: '2026-12-01',
        dateTo: '2026-12-17',
        invoiceFilter: 'invoiced',
      }),
    ).toEqual({
      search: 'Kingsbury',
      date_from: '2026-12-01',
      date_to: '2026-12-17',
      invoiced: true,
    })
  })
})

describe('hasActiveBillFilters', () => {
  it('is false with the default tab and no search or dates', () => {
    expect(hasActiveBillFilters(noFilters)).toBe(false)
  })

  it('treats the invoice tab as an active filter', () => {
    expect(hasActiveBillFilters({ ...noFilters, invoiceFilter: 'invoiced' })).toBe(true)
    expect(hasActiveBillFilters({ ...noFilters, invoiceFilter: 'uninvoiced' })).toBe(true)
  })
})
