import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { emptyDraft } from '../lib/pos'
import type { PosDraft, PosOrderMeta } from '../types'
import { PosCollectionPanel } from './pos-collection-panel'

/**
 * 0006 actor attribution (display boundary): legacy collection/audit entries
 * whose stored actor is blank must be shown as the generic operator fallback,
 * never attributed to whoever is viewing the panel now. The panel receives
 * no current-viewer actor, so a blank stored actor can only render the
 * fallback. Entries are passed raw (bypassing normaliseMeta) to prove the
 * panel itself normalises at render time.
 */
describe('0006 actor attribution: collection panel display', () => {
  const meta: PosOrderMeta = {
    version: 1,
    priority: 'NORMAL',
    processing: 'PENDING',
    collection: 'PARTIALLY_COLLECTED',
    payment: 'UNPAID',
    lines: [],
    collections: [
      {
        id: 'c-legacy',
        receiptNo: 'COL-LEGACY',
        at: '2026-12-01T09:00:00.000Z',
        by: '   ',
        lines: [{ lineId: 'l1', itemName: 'Shirt', quantity: 1 }],
      },
      {
        id: 'c-named',
        receiptNo: 'COL-NAMED',
        at: '2026-12-02T09:00:00.000Z',
        by: '  Kasun Bandara ',
        lines: [{ lineId: 'l1', itemName: 'Trousers', quantity: 2 }],
      },
    ],
    audit: [
      {
        id: 'a-legacy',
        at: '2026-12-01T09:00:00.000Z',
        actor: '',
        action: 'Order created',
        detail: 'legacy entry with no actor',
      },
      {
        id: 'a-named',
        at: '2026-12-02T09:00:00.000Z',
        actor: '  Nimal Perera ',
        action: 'Order updated',
        detail: 'named entry',
      },
    ],
  }
  const draft: PosDraft = { ...emptyDraft(), billId: 'bill-1', billNumber: 'BILL-1', meta }

  const markup = renderToStaticMarkup(
    createElement(PosCollectionPanel, {
      draft,
      pending: false,
      paymentHistory: [],
      onCollect: () => undefined,
    }),
  )

  it('shows the generic fallback for blank stored collection/audit actors', () => {
    expect(markup).toContain('Collected by POS operator')
    expect(markup).toContain('POS operator ·')
    expect(markup).not.toContain('Collected by  ')
    expect(markup).not.toContain('Collected by</span>')
  })

  it('preserves and trims real stored actors verbatim', () => {
    expect(markup).toContain('Collected by Kasun Bandara')
    expect(markup).toContain('Nimal Perera ·')
  })
})
