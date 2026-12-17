/** Which side physically holds a linen piece, derived from its status. */
export type LinenCustody = 'hotel' | 'laundry' | 'exception' | 'retired' | 'unknown'

/**
 * The status is the server's custody record: a piece is with the hotel while
 * it sits in stock or at the client, with the laundry from pickup through
 * delivery, an exception when it is lost or damaged, and retired once written
 * off. Statuses not listed here have no known holder.
 */
const CUSTODY_BY_STATUS: Record<string, LinenCustody> = {
 // On the hotel's premises.
 IN_STOCK: 'hotel',
 AT_CLIENT: 'hotel',
 // In the laundry's hands, from collection to delivery.
 COLLECTED: 'laundry',
 AT_LAUNDRY: 'laundry',
 WASHING: 'laundry',
 DRYING: 'laundry',
 PRESSING: 'laundry',
 READY: 'laundry',
 DELIVERED: 'laundry',
 // Lost or unusable, but not yet written off.
 MISSING: 'exception',
 DAMAGED: 'exception',
 RETIRED: 'retired',
}

export function custodyOf(status?: string | null): LinenCustody {
 const key = (status ?? '').trim().toUpperCase()
 return CUSTODY_BY_STATUS[key] ?? 'unknown'
}

/** True when a movement crossed custody groups, i.e. the holder changed. */
export function isCustodyHandover(fromStatus?: string | null, toStatus?: string | null): boolean {
 return custodyOf(fromStatus) !== custodyOf(toStatus)
}

/**
 * Which side performs an action. Mirrors the custody grouping of
 * `GET /linens/transitions`; when that catalogue is at hand pass its
 * `transition.custody` to `custodyWarning` instead of relying on this map.
 * Exception actions are usable from either side, so they never warn.
 */
const CUSTODY_BY_ACTION: Record<string, LinenCustody> = {
 collect: 'hotel',
 linen_out: 'hotel',
 confirm_receipt: 'hotel',
 restock: 'laundry',
 receive: 'laundry',
 start_wash: 'laundry',
 complete_wash: 'laundry',
 press: 'laundry',
 ready: 'laundry',
 deliver: 'laundry',
 retire: 'laundry',
 mark_missing: 'exception',
 mark_damaged: 'exception',
}

export function custodyOfAction(action?: string | null): LinenCustody {
 const key = (action ?? '').trim().toLowerCase()
 return CUSTODY_BY_ACTION[key] ?? 'unknown'
}

/**
 * Advisory warning when an action is applied to a piece held by the other
 * side of custody. Returns the message to show, or null when the sides agree,
 * either side is unknown, or the action is an exception.
 *
 * `actionCustody` is the server's grouping when the caller already has the
 * transitions catalogue; it wins over the local map. This never blocks the
 * action — the caller always keeps it enabled.
 */
export function custodyWarning(
 action: string | null | undefined,
 status: string | null | undefined,
 actionCustody?: LinenCustody | null,
): string | null {
 const side = actionCustody && actionCustody !== 'unknown' ? actionCustody : custodyOfAction(action)
 const holder = custodyOf(status)
 if (side === 'laundry' && holder === 'hotel') return 'This piece is still with the hotel'
 if (side === 'hotel' && holder === 'laundry') return 'This piece is still with the laundry'
 return null
}

export const CUSTODY_META: Record<LinenCustody, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }> = {
 hotel: { label: 'With hotel', tone: 'success' },
 laundry: { label: 'With laundry', tone: 'warning' },
 exception: { label: 'Exception', tone: 'danger' },
 retired: { label: 'Retired', tone: 'neutral' },
 unknown: { label: 'Unknown', tone: 'neutral' },
}
