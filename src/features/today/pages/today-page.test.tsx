import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The card's empty state must never be painted over a failed query, so the
// queries are driven directly from one mutable object per test.
const queries = vi.hoisted(() => ({
  adjustments: { data: undefined as unknown, isLoading: false, isError: false, refetch: vi.fn() },
  reconciliation: { data: undefined as unknown, isLoading: false, isError: false, refetch: vi.fn() },
}))

vi.mock('../hooks/useDailyOps', () => ({
  opsKeys: { all: ['ops'] },
  useAdjustments: () => queries.adjustments,
  useReconciliationIssues: () => queries.reconciliation,
  useApproveAdjustment: () => ({ isPending: false, mutate: vi.fn() }),
  useRejectAdjustment: () => ({ isPending: false, mutate: vi.fn() }),
  useReopenLegacyBatch: () => ({ isPending: false, mutate: vi.fn() }),
  useCloseDay: () => ({ isPending: false, mutate: vi.fn() }),
  useDayClose: () => ({ data: null, isLoading: false }),
  useDayExpenses: () => ({ data: [] }),
  useDayMoney: () => ({ data: undefined, isLoading: false }),
  useEvents: () => ({ data: [], isLoading: false }),
  usePendingGatePasses: () => ({ data: [], isLoading: false }),
  usePendingResend: () => ({ data: [], isLoading: false }),
}))

import { AttentionQueue } from './today-page'

const render = () =>
  renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(MemoryRouter, null, createElement(AttentionQueue)),
    ),
  )

beforeEach(() => {
  queries.adjustments = { data: [], isLoading: false, isError: false, refetch: vi.fn() }
  queries.reconciliation = { data: { items: [], summary: {} }, isLoading: false, isError: false, refetch: vi.fn() }
})

describe('Needs attention', () => {
  it('says all clear only when both feeds loaded and are empty', () => {
    const html = render()
    expect(html).toContain('All clear')
    expect(html).not.toContain('Could not load what needs attention')
  })

  it('reports the failure instead of all clear when adjustments fail', () => {
    queries.adjustments = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() }
    const html = render()
    expect(html).toContain('Could not load what needs attention')
    expect(html).toContain('Try again')
    expect(html).not.toContain('All clear')
    expect(html).not.toContain('0 open')
  })

  it('reports the failure instead of all clear when reconciliation fails', () => {
    queries.reconciliation = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() }
    const html = render()
    expect(html).toContain('Could not load what needs attention')
    expect(html).not.toContain('All clear')
  })

  it('keeps showing loaded issues while the other feed is in error', () => {
    queries.adjustments = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() }
    queries.reconciliation = {
      data: {
        items: [
          {
            id: 'gp-9',
            gate_pass_number: 'GP-0998',
            client_name: 'Kingsbury Hotel',
            status: 'DELIVERED',
            legacy_marked: false,
            issues: [{ code: 'NEGATIVE_BALANCE', message: 'Delivered more than received' }],
          },
        ],
        summary: {},
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }
    const html = render()
    expect(html).toContain('Could not load what needs attention')
    expect(html).toContain('GP-0998')
    expect(html).not.toContain('All clear')
  })
})
