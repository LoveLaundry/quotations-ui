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

export const CUSTODY_META: Record<LinenCustody, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }> = {
 hotel: { label: 'With hotel', tone: 'success' },
 laundry: { label: 'With laundry', tone: 'warning' },
 exception: { label: 'Exception', tone: 'danger' },
 retired: { label: 'Retired', tone: 'neutral' },
 unknown: { label: 'Unknown', tone: 'neutral' },
}
