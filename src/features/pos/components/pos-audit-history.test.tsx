import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { emptyDraft } from '../lib/pos'
import type { PosDraft, PosOrderMeta } from '../types'
import { PosCollectionPanel } from './pos-collection-panel'

/**
 * 0007 audit log (display boundary): the Audit history panel receives the
 * stored trail raw (bypassing normaliseMeta, as a legacy draft would) and
 * must still render a truthful trail — duplicate ids shown once, blank
 * action rows omitted, corrupt timestamps labelled instead of
 * `Invalid Date`, and the count badge matching what is rendered.
 */
describe('0007 audit log: audit history panel', () => {
  const meta: PosOrderMeta = {
    version: 1,
    priority: 'NORMAL',
    processing: 'PENDING',
    collection: 'NOT_COLLECTED',
    payment: 'UNPAID',
    lines: [],
    collections: [],
    audit: [
      { id: 'a-dup', at: '2026-12-02T09:00:00.000Z', actor: ' Kasun Bandara ', action: 'Order updated', detail: 'newest saved copy' },
      { id: 'a-dup', at: '2026-12-02T09:00:00.000Z', actor: 'Kasun Bandara', action: 'Order updated', detail: 'stale double-written copy' },
      { id: 'a-blank', at: '2026-12-02T10:00:00.000Z', actor: 'Kasun Bandara', action: '   ', detail: 'row without an action' },
      { id: 'a-undated', at: 'not-a-date', actor: '', action: 'Order created', detail: 'legacy entry with corrupt timestamp' },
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

  it('shows each audit id once, keeping the newest copy', () => {
    expect(markup).toContain('newest saved copy')
    expect(markup).not.toContain('stale double-written copy')
    expect(markup).toContain('Kasun Bandara ·')
  })

  it('omits blank-action rows and counts only rendered entries', () => {
    expect(markup).not.toContain('row without an action')
    // The audit count badge sits in the pos-audit-title header block.
    expect(markup).toContain('pos-audit-title')
    expect(markup).toContain('Audit history</h2><span class="pos-count">2</span>')
  })

  it('labels corrupt legacy timestamps instead of Invalid Date', () => {
    expect(markup).toContain('legacy entry with corrupt timestamp')
    expect(markup).toContain('POS operator · No timestamp recorded')
    expect(markup).not.toContain('Invalid Date')
  })
})
