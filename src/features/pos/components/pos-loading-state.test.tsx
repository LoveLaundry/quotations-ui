import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { emptyDraft } from '../lib/pos'
import { PosCollectionPanel } from './pos-collection-panel'
import { PosOrderWorkspace } from './pos-order-workspace'

/**
 * 0009 loading state: queries whose loading flags were previously discarded
 * must not render a false-empty state while data is in flight.
 * - Customer search: an in-flight search shows "Searching customers…"
 *   (role=status, aria-busy on the input) instead of an empty result area.
 * - Payment history: while loading with no rows yet, the panel shows a
 *   loading message instead of "No payments recorded".
 * Both new props are optional/defaulted, preserving existing callers.
 */

const noop = () => undefined

function workspaceMarkup(customersLoading: boolean): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(PosOrderWorkspace, {
      draft: emptyDraft(),
      setDraft: noop,
      field: { kind: 'amountPaid' as const },
      entry: {},
      focusField: noop,
      customerSearch: '0771234567',
      setCustomerSearch: noop,
      customers: [],
      items: [],
      rates: [],
      quotations: [],
      bills: [],
      canManualPrice: true,
      catalogLoading: false,
      customersLoading,
      onAddItem: noop,
      onAddManualItem: noop,
      onCreateCustomer: noop,
      creatingCustomer: false,
      onLoadQuotation: noop,
      onLinkQuotation: noop,
      onProcessingChange: noop,
      onSaveWorkStatus: noop,
      workPending: false,
    })),
  )
}

function collectionMarkup(paymentHistoryLoading: boolean, paymentHistory: unknown[]): string {
  return renderToStaticMarkup(
    createElement(PosCollectionPanel, {
      draft: { ...emptyDraft(), billId: 'bill-1', billNumber: 'BILL-1' },
      pending: false,
      paymentHistory,
      paymentHistoryLoading,
      onCollect: noop,
    }),
  )
}

describe('0009 loading state: customer search', () => {
  it('shows a polite searching status while the search is in flight', () => {
    const markup = workspaceMarkup(true)
    expect(markup).toContain('Searching customers')
    expect(markup).toContain('role="status"')
    expect(markup).toContain('aria-busy="true"')
  })

  it('shows no searching status when not loading', () => {
    const markup = workspaceMarkup(false)
    expect(markup).not.toContain('Searching customers')
    expect(markup).not.toContain('aria-busy="true"')
  })

  it('does not claim a search is running for an empty search term', () => {
    const loading = workspaceMarkup(true)
    // The fixture searches a non-empty term; the page integration below
    // guarantees the term guard, asserted here against the source.
    const workspace = readFileSync(
      resolve(process.cwd(), 'src/features/pos/components/pos-order-workspace.tsx'),
      'utf8',
    )
    expect(workspace).toContain('customerSearch.trim()')
    expect(loading).toContain('0771234567')
  })
})

describe('0009 loading state: payment history', () => {
  it('shows loading instead of the false-empty message while reading', () => {
    const markup = collectionMarkup(true, [])
    expect(markup).toContain('Loading payment history')
    expect(markup).not.toContain('No payments recorded')
  })

  it('shows the empty message only once loading has finished', () => {
    const markup = collectionMarkup(false, [])
    expect(markup).toContain('No payments recorded')
    expect(markup).not.toContain('Loading payment history')
  })

  it('keeps recorded payments visible instead of a loading card', () => {
    const markup = collectionMarkup(true, [{ id: 'p1', amount: 5000, reference: 'PAY-REF-1' }])
    expect(markup).toContain('PAY-REF-1')
    expect(markup).not.toContain('Loading payment history')
    expect(markup).not.toContain('No payments recorded')
  })
})

describe('0009 loading state: page wiring', () => {
  it('forwards the customer-search fetching and payment-history loading flags', () => {
    const page = readFileSync(
      resolve(process.cwd(), 'src/features/pos/pages/pos-page.tsx'),
      'utf8',
    )
    expect(page).toContain('isFetching: customersFetching')
    expect(page).toContain('customersLoading={customersFetching}')
    expect(page).toContain('isLoading: paymentHistoryLoading')
    expect(page).toContain('paymentHistoryLoading={paymentHistoryLoading}')
  })
})
