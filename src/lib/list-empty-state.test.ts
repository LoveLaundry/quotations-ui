import { describe, expect, it } from 'vitest'
import { listEmptyCopy } from './list-empty-state'

const base = {
  emptyTitle: 'No bills found',
  emptyDetail: 'Create your first bill from an existing quotation.',
}

describe('listEmptyCopy', () => {
  it('keeps the page’s normal copy when nothing is filtered', () => {
    expect(listEmptyCopy({ ...base, filtersActive: false })).toEqual({
      title: 'No bills found',
      detail: 'Create your first bill from an existing quotation.',
    })
  })

  it('says the filters are the reason when they are active', () => {
    expect(listEmptyCopy({ ...base, filtersActive: true })).toEqual({
      title: 'No records match these filters',
      detail: 'Clear or widen the filters to see more.',
    })
  })

  it('lets a page supply its own filtered wording', () => {
    expect(
      listEmptyCopy({
        ...base,
        filtersActive: true,
        filteredTitle: 'No invoices match these filters',
        filteredDetail: 'Try another invoice number or customer.',
      }),
    ).toEqual({
      title: 'No invoices match these filters',
      detail: 'Try another invoice number or customer.',
    })
  })

  it('ignores the filtered overrides when nothing is filtered', () => {
    expect(
      listEmptyCopy({
        ...base,
        filtersActive: false,
        filteredTitle: 'No invoices match these filters',
        filteredDetail: 'Try another invoice number or customer.',
      }),
    ).toEqual({
      title: 'No bills found',
      detail: 'Create your first bill from an existing quotation.',
    })
  })
})
