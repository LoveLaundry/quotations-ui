export interface ListEmptyCopyOptions {
  /** Whether any list control is currently narrowing the results. */
  filtersActive: boolean
  /** Copy for a genuinely empty list (nothing recorded yet). */
  emptyTitle: string
  emptyDetail: string
  /** Copy for a list emptied by filters; defaults to the shared wording. */
  filteredTitle?: string
  filteredDetail?: string
}

export interface ListEmptyCopy {
  title: string
  detail: string
}

const DEFAULT_FILTERED_TITLE = 'No records match these filters'
const DEFAULT_FILTERED_DETAIL = 'Clear or widen the filters to see more.'

/**
 * Empty-state copy for list pages.
 *
 * A list that is empty because of filters must say so — and offer a way out —
 * instead of pretending there is no data yet. Pages keep their own wording for
 * the genuinely empty case.
 */
export function listEmptyCopy({
  filtersActive,
  emptyTitle,
  emptyDetail,
  filteredTitle = DEFAULT_FILTERED_TITLE,
  filteredDetail = DEFAULT_FILTERED_DETAIL,
}: ListEmptyCopyOptions): ListEmptyCopy {
  if (filtersActive) return { title: filteredTitle, detail: filteredDetail }
  return { title: emptyTitle, detail: emptyDetail }
}
