import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bill } from '../../../types/bill'

// The page is driven by list hooks and the hotel scope; mock both so the
// rendered markup and the bills query params can be inspected directly.
const hooks = vi.hoisted(() => ({
  useBills: vi.fn(),
  useUnbilledGatePasses: vi.fn(),
  useDeleteBill: vi.fn(),
}))

vi.mock('../hooks/useBills', () => ({
  useBills: hooks.useBills,
  useUnbilledGatePasses: hooks.useUnbilledGatePasses,
  useDeleteBill: hooks.useDeleteBill,
}))

vi.mock('../../../context/HotelContext', () => ({
  useHotelScope: () => ({
    hotel: undefined,
    hotelId: undefined,
    isAdmin: true,
    showAllHotels: true,
    isAllScope: true,
  }),
}))

import BillsListPage from './bills-list-page'

const bill: Bill = {
  id: 'bill-1',
  quotation_id: 'q-1',
  client_name: 'Kingsbury Hotel',
  items: [],
  total_quantity: 2,
  total_amount: 1000,
  created_at: '2026-12-17T00:00:00Z',
}

function renderPage() {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(MemoryRouter, null, createElement(BillsListPage)),
    ),
  )
}

beforeEach(() => {
  hooks.useBills.mockReturnValue({
    data: { items: [bill], total: 1 },
    isLoading: false,
    isError: false,
    error: null,
  })
  hooks.useUnbilledGatePasses.mockReturnValue({ data: [], isLoading: false })
  hooks.useDeleteBill.mockReturnValue({ mutate: vi.fn(), isPending: false })
})

describe('Bills list invoice filter', () => {
  it('renders the invoice filter tabs', () => {
    const html = renderPage()
    expect(html).toContain('Invoiced')
    expect(html).toContain('Not invoiced')
  })

  it('passes the invoice filter into the bills query', () => {
    renderPage()
    const params = hooks.useBills.mock.calls[0][0]
    expect('invoiced' in params).toBe(true)
    expect(params.invoiced).toBeUndefined()
  })
})
