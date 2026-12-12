import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ErrorState } from '../../../components/ui/error-state'
import { computeTotals, emptyDraft } from '../lib/pos'
import type { PosCustomer } from '../types'
import { PosAttentionBoard } from './pos-attention-board'
import { PosBillingPanel } from './pos-billing-panel'
import { PosCollectionPanel } from './pos-collection-panel'
import { PosOrderWorkspace } from './pos-order-workspace'

/**
 * 0011 error state: a failed read must say what failed (role="alert") and
 * must never be rendered as its loading or empty counterpart.
 * - Customer search: a failed search is a CUSTOMER SEARCH ERROR alert, not
 *   the "No customers match" empty state (0010) that would invite a duplicate
 *   registration, and not the "Searching customers…" loading state (0009).
 * - Catalogue: a failed catalogue load outranks loading/empty and is an
 *   alert (previously only a polite status).
 * - Attention board: a failed order load is an ORDER LOAD ERROR alert,
 *   outranking loading/empty.
 * - Payment history: a failed read is a PAYMENT HISTORY ERROR alert, not
 *   the false-empty "No payments recorded".
 * - Save/payment failures surface through the billing panel error summary.
 * - Shared ErrorState: titled, described, alert-announced, retryable.
 * New props are optional/defaulted, preserving existing callers. Page-side
 * wiring passes through safePosError (0008) so secrets/stack traces from a
 * failed request never reach the alert body.
 */

const noop = () => undefined

function workspaceMarkup(overrides: {
  customerSearch?: string
  customersLoading?: boolean
  customersError?: string
  catalogError?: string
  catalogLoading?: boolean
  customers?: PosCustomer[]
} = {}): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(PosOrderWorkspace, {
      draft: emptyDraft(),
      setDraft: noop,
      field: { kind: 'amountPaid' as const },
      entry: {},
      focusField: noop,
      customerSearch: overrides.customerSearch ?? '',
      setCustomerSearch: noop,
      customers: overrides.customers ?? [],
      items: [],
      rates: [],
      quotations: [],
      bills: [],
      canManualPrice: true,
      catalogLoading: overrides.catalogLoading ?? false,
      catalogError: overrides.catalogError,
      customersLoading: overrides.customersLoading ?? false,
      customersError: overrides.customersError,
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

describe('0011 error state: POS customer search', () => {
  it('shows an alert instead of the no-match empty state when the search fails', () => {
    const markup = workspaceMarkup({ customerSearch: '0779999999', customersError: 'Could not search customers.' })
    expect(markup).toContain('CUSTOMER SEARCH ERROR')
    expect(markup).toContain('Could not search customers.')
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('aria-live="assertive"')
    expect(markup).not.toContain('No customers match')
    expect(markup).not.toContain('Searching customers')
  })

  it('shows the no-match empty state only when the settled search actually succeeded', () => {
    const markup = workspaceMarkup({ customerSearch: '0779999999' })
    expect(markup).toContain('No customers match')
    expect(markup).not.toContain('CUSTOMER SEARCH ERROR')
  })

  it('shows no search error before any search term is entered', () => {
    const markup = workspaceMarkup({ customersError: 'Could not search customers.' })
    expect(markup).not.toContain('CUSTOMER SEARCH ERROR')
    expect(markup).not.toContain('No customers match')
  })

  it('keeps matching customers visible instead of a search error card', () => {
    const markup = workspaceMarkup({
      customerSearch: '0771234567',
      customersError: 'Could not search customers.',
      customers: [{ id: 'cust-1', name: 'Nimal Perera', phone: '0771234567' }],
    })
    expect(markup).toContain('Nimal Perera')
    expect(markup).not.toContain('CUSTOMER SEARCH ERROR')
  })
})

describe('0011 error state: POS catalogue', () => {
  it('announces a catalogue load failure as an alert above the empty guidance', () => {
    const markup = workspaceMarkup({ catalogError: 'Could not load the catalogue.' })
    expect(markup).toContain('CATALOG ERROR')
    // Static markup escapes the apostrophe in the catalogue title.
    expect(markup).toContain('Could not load this tenant')
    expect(markup).toContain('Could not load the catalogue.')
    expect(markup).toContain('role="alert"')
    expect(markup).not.toContain('No catalogue items are configured')
  })

  it('prefers the catalogue error over the catalogue loading message', () => {
    const markup = workspaceMarkup({ catalogError: 'Could not load the catalogue.', catalogLoading: true })
    expect(markup).toContain('CATALOG ERROR')
    expect(markup).not.toContain('Loading items from this tenant')
  })
})

describe('0011 error state: POS attention board', () => {
  function boardMarkup(overrides: { loading?: boolean; error?: string } = {}): string {
    return renderToStaticMarkup(
      createElement(PosAttentionBoard, {
        views: [],
        loading: overrides.loading ?? false,
        error: overrides.error,
        onSelect: noop,
      }),
    )
  }

  it('announces a failed order load as an alert instead of the empty board', () => {
    const markup = boardMarkup({ error: 'Could not load saved orders.' })
    expect(markup).toContain('ORDER LOAD ERROR')
    expect(markup).toContain('Could not load saved orders.')
    expect(markup).toContain('role="alert"')
    expect(markup).not.toContain('NO ORDERS IN THIS VIEW')
    expect(markup).not.toContain('LOADING QUEUE')
  })

  it('shows loading, then empty, when there is no load error', () => {
    expect(boardMarkup({ loading: true })).toContain('LOADING QUEUE')
    const empty = boardMarkup()
    expect(empty).toContain('NO ORDERS IN THIS VIEW')
    expect(empty).not.toContain('ORDER LOAD ERROR')
  })
})

describe('0011 error state: POS payment history', () => {
  function collectionMarkup(overrides: {
    paymentHistoryError?: string
    paymentHistoryLoading?: boolean
    paymentHistory?: unknown[]
  } = {}): string {
    return renderToStaticMarkup(
      createElement(PosCollectionPanel, {
        draft: { ...emptyDraft(), billId: 'bill-1', billNumber: 'BILL-1' },
        pending: false,
        paymentHistory: overrides.paymentHistory ?? [],
        paymentHistoryLoading: overrides.paymentHistoryLoading ?? false,
        paymentHistoryError: overrides.paymentHistoryError,
        onCollect: noop,
      }),
    )
  }

  it('shows an alert instead of the false-empty message when the read fails', () => {
    const markup = collectionMarkup({ paymentHistoryError: 'Could not load payment history.' })
    expect(markup).toContain('PAYMENT HISTORY ERROR')
    expect(markup).toContain('Could not load payment history.')
    expect(markup).toContain('role="alert"')
    expect(markup).not.toContain('No payments recorded')
    expect(markup).not.toContain('Loading payment history')
  })

  it('shows the empty message only once a successful read returns no rows', () => {
    const markup = collectionMarkup()
    expect(markup).toContain('No payments recorded')
    expect(markup).not.toContain('PAYMENT HISTORY ERROR')
  })

  it('keeps already-recorded payments visible instead of an error card', () => {
    const markup = collectionMarkup({
      paymentHistoryError: 'Could not load payment history.',
      paymentHistory: [{ id: 'p1', amount: 5000, reference: 'PAY-REF-1' }],
    })
    expect(markup).toContain('PAY-REF-1')
    expect(markup).not.toContain('PAYMENT HISTORY ERROR')
    expect(markup).not.toContain('No payments recorded')
  })
})

describe('0011 error state: POS billing panel save failures', () => {
  function billingMarkup(errors: string[]): string {
    const draft = emptyDraft()
    return renderToStaticMarkup(
      createElement(PosBillingPanel, {
        draft,
        totals: computeTotals(draft, 0),
        entry: {},
        field: { kind: 'amountPaid' as const },
        errors,
        savePending: false,
        paymentPending: false,
        onFocusField: noop,
        onKey: noop,
        onSetAmountPaid: noop,
        onPaymentMethodChange: noop,
        onSave: noop,
        onSaveAndPrint: noop,
        onRecordPayment: noop,
      }),
    )
  }

  it('announces save failures as one assertive error summary', () => {
    const markup = billingMarkup(['Could not save the order.'])
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('Could not save the order.')
  })

  it('renders no error summary when there are no failures', () => {
    const markup = billingMarkup([])
    expect(markup).not.toContain('ERROR SUMMARY')
    expect(markup).not.toContain('role="alert"')
  })
})

describe('0011 error state: shared ErrorState', () => {
  it('renders the default failure as an alert with a way out', () => {
    const html = renderToStaticMarkup(createElement(ErrorState, null))
    expect(html).toContain('role="alert"')
    expect(html).toContain('Could not load this data')
    expect(html).toContain('The request did not complete.')
  })

  it('renders custom title, description, retry, and secondary action', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, {
        title: 'Could not load bills',
        description: 'Check the connection and try again.',
        onRetry: noop,
        retryLabel: 'Retry bills',
        action: createElement('button', { type: 'button' }, 'Go to dashboard'),
      }),
    )
    expect(html).toContain('Could not load bills')
    expect(html).toContain('Check the connection and try again.')
    expect(html).toContain('Retry bills')
    expect(html).toContain('Go to dashboard')
  })

  it('renders no retry control when no retry handler or action is supplied', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, { title: 'Could not load bills', description: 'Check the connection.' }),
    )
    expect(html).not.toContain('<button')
  })
})

describe('0011 error state: page wiring', () => {
  it('forwards sanitized customer-search and payment-history failures to the panels', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/features/pos/pages/pos-page.tsx'), 'utf8')
    expect(page).toContain('isError: customersError')
    expect(page).toContain('error: customersLoadError')
    expect(page).toContain("safePosError(customersLoadError, 'Could not search customers.')")
    expect(page).toContain('customersError={customersError ?')
    expect(page).toContain('isError: paymentHistoryError')
    expect(page).toContain('error: paymentHistoryLoadError')
    expect(page).toContain("safePosError(paymentHistoryLoadError, 'Could not load payment history.')")
    expect(page).toContain('paymentHistoryError={paymentHistoryError ?')
    // Pre-existing catalogue / order-board wiring stays intact.
    expect(page).toContain("safePosError(catalogLoadError, 'Could not load the catalogue.')")
    expect(page).toContain("safePosError(billsLoadError, 'Could not load saved orders.')")
  })
})
