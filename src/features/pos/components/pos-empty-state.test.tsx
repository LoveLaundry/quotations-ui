import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DataTable } from '../../../components/ui/data-table'
import { EmptyState, TableEmptyRow } from '../../../components/ui/empty-state'
import { emptyDraft, emptyLine } from '../lib/pos'
import type { PosCustomer, PosDraft } from '../types'
import { PosCollectionPanel } from './pos-collection-panel'
import { PosOrderWorkspace } from './pos-order-workspace'

/**
 * 0010 empty state: a finished query/list with no rows must say what is
 * missing and what to do next — never a silent blank, and never while the
 * 0009 loading state is still in flight.
 * - POS customer search: a settled no-match search (previously silent)
 *   shows a polite status naming the term and offering registration.
 * - POS order lines / collection events / payments / audit: existing
 *   empty copy is announced via role="status".
 * - Shared EmptyState / TableEmptyRow / DataTable fallback: titled,
 *   described, actionable where the caller supplies an action, and
 *   announced as a status.
 */

const noop = () => undefined

function workspaceMarkup(overrides: {
  customerSearch?: string
  customersLoading?: boolean
  customers?: PosCustomer[]
  draft?: PosDraft
} = {}): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(PosOrderWorkspace, {
      draft: overrides.draft ?? emptyDraft(),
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
      catalogLoading: false,
      customersLoading: overrides.customersLoading ?? false,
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

describe('0010 empty state: POS customer search', () => {
  it('shows a polite no-match message with a registration next step once settled', () => {
    const markup = workspaceMarkup({ customerSearch: '0779999999' })
    expect(markup).toContain('No customers match')
    expect(markup).toContain('0779999999')
    expect(markup).toContain('Register a new customer')
    expect(markup).toContain('role="status"')
    expect(markup).toContain('aria-live="polite"')
    expect(markup).not.toContain('Searching customers')
  })

  it('shows loading instead of the no-match message while the search is in flight', () => {
    const markup = workspaceMarkup({ customerSearch: '0779999999', customersLoading: true })
    expect(markup).toContain('Searching customers')
    expect(markup).toContain('aria-busy="true"')
    expect(markup).not.toContain('No customers match')
  })

  it('shows no customer empty state before any search term is entered', () => {
    const markup = workspaceMarkup({ customerSearch: '' })
    expect(markup).not.toContain('No customers match')
    expect(markup).not.toContain('Searching customers')
  })

  it('shows matching customers instead of the empty message', () => {
    const markup = workspaceMarkup({
      customerSearch: '0771234567',
      customers: [{ id: 'cust-1', name: 'Nimal Perera', phone: '0771234567' }],
    })
    expect(markup).toContain('Nimal Perera')
    expect(markup).not.toContain('No customers match')
  })
})

describe('0010 empty state: POS order lines and catalogue', () => {
  it('announces the start-order empty line when there are no lines', () => {
    const markup = workspaceMarkup()
    expect(markup).toContain('Choose a service and an item to start the order.')
    expect(markup).toContain('role="status"')
  })

  it('drops the empty line once an item is added', () => {
    const draft: PosDraft = {
      ...emptyDraft(),
      lines: [{ ...emptyLine('line-1'), itemName: 'Shirt', service: 'Washing', quantity: 2, unitPrice: 350 }],
    }
    const markup = workspaceMarkup({ draft })
    expect(markup).toContain('Shirt')
    expect(markup).not.toContain('Choose a service and an item to start the order.')
  })

  it('keeps the catalogue empty guidance when no items are configured', () => {
    const markup = workspaceMarkup()
    expect(markup).toContain('No catalogue items are configured for this laundry.')
    expect(markup).toContain('configure items in Items')
  })
})

describe('0010 empty state: POS collection panel', () => {
  const markup = renderToStaticMarkup(
    createElement(PosCollectionPanel, {
      draft: { ...emptyDraft(), billId: 'bill-1', billNumber: 'BILL-1' },
      pending: false,
      paymentHistory: [],
      onCollect: noop,
    }),
  )

  it('announces the empty collection-events message', () => {
    expect(markup).toContain('No collection has been recorded yet.')
    expect(markup).toContain('role="status"')
    expect(markup).toContain('aria-live="polite"')
  })

  it('announces the empty payment-history message once loading has finished', () => {
    expect(markup).toContain('No payments recorded. Use the Amount paid field in the billing panel.')
  })

  it('announces the empty audit-history message', () => {
    expect(markup).toContain('Status changes and collection events will appear here.')
  })
})

describe('0010 empty state: shared EmptyState', () => {
  it('renders the default title as a polite status', () => {
    const html = renderToStaticMarkup(createElement(EmptyState, null))
    expect(html).toContain('role="status"')
    expect(html).toContain('Nothing here yet')
    expect(html).toContain('empty-state')
  })

  it('uses kind wording when no title is supplied', () => {
    const html = renderToStaticMarkup(createElement(EmptyState, { kind: 'search' }))
    expect(html).toContain('No matches')
  })

  it('renders custom title, description, and action', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: 'No bills found',
        description: 'No bills match your filters.',
        action: createElement('button', { type: 'button' }, 'Clear filters'),
      }),
    )
    expect(html).toContain('No bills found')
    expect(html).toContain('No bills match your filters.')
    expect(html).toContain('Clear filters')
  })

  it('drops the panel chrome in bare mode but keeps the status role', () => {
    const html = renderToStaticMarkup(createElement(EmptyState, { bare: true, title: 'Nothing here yet' }))
    expect(html).toContain('role="status"')
    expect(html).not.toContain('bg-[var(--surface-2)]')
  })
})

describe('0010 empty state: TableEmptyRow', () => {
  it('renders a full-width row with the historical default headline and status role', () => {
    const html = renderToStaticMarkup(
      createElement('table', null, createElement('tbody', null, createElement(TableEmptyRow, { colSpan: 4 }))),
    )
    expect(html).toContain('colSpan="4"')
    expect(html).toContain('Nothing to show yet')
    expect(html).toContain('role="status"')
  })

  it('uses kind wording and renders an action when supplied', () => {
    const html = renderToStaticMarkup(
      createElement(
        'table',
        null,
        createElement(
          'tbody',
          null,
          createElement(TableEmptyRow, {
            colSpan: 3,
            kind: 'search',
            description: 'Try a different search term.',
            action: createElement('button', { type: 'button' }, 'Clear search'),
          }),
        ),
      ),
    )
    expect(html).toContain('No matches')
    expect(html).toContain('Try a different search term.')
    expect(html).toContain('Clear search')
  })

  it('keeps an explicit title over kind wording', () => {
    const html = renderToStaticMarkup(
      createElement(
        'table',
        null,
        createElement('tbody', null, createElement(TableEmptyRow, { colSpan: 2, kind: 'search', title: 'No items found' })),
      ),
    )
    expect(html).toContain('No items found')
    expect(html).not.toContain('No matches')
  })
})

describe('0010 empty state: DataTable fallback', () => {
  const columns = [{ key: 'name', header: 'Name' }]

  it('shows the shared fallback empty message for zero rows', () => {
    const html = renderToStaticMarkup(createElement(DataTable, { columns, data: [] }))
    expect(html).toContain('Nothing to show yet')
    expect(html).toContain('There are no records to display here yet.')
    expect(html).toContain('role="status"')
  })

  it('shows rows instead of the empty message when data exists', () => {
    const html = renderToStaticMarkup(createElement(DataTable, { columns, data: [{ name: 'Shirt' }] }))
    expect(html).toContain('Shirt')
    expect(html).not.toContain('There are no records to display here yet.')
  })

  it('prefers a caller-supplied emptyState over the fallback', () => {
    const html = renderToStaticMarkup(
      createElement(DataTable, {
        columns,
        data: [],
        emptyState: createElement(EmptyState, { title: 'No bills found', bare: true }),
      }),
    )
    expect(html).toContain('No bills found')
    expect(html).not.toContain('There are no records to display here yet.')
  })
})

describe('0010 empty state: held carts wiring', () => {
  it('announces the no-held-carts message in the POS page', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/features/pos/pages/pos-page.tsx'), 'utf8')
    expect(page).toContain('role="status"')
    expect(page).toContain('No held carts. Press Hold (F8) to park the current order.')
  })
})
