import type { User } from '../types/auth'
import { isPlatformAdmin, roleOf } from './access'

export type ScanSide = 'hotel' | 'laundry' | 'platform' | 'unknown'

/**
 * Canonical scan action vocabulary. `linen_out` is the hotel outbound action
 * and maps to the same lifecycle outcome as `collect` (COLLECTED).
 */
export const SCAN_ACTION_VALUES = [
  'collect',
  'linen_out',
  'confirm_receipt',
  'restock',
  'receive',
  'start_wash',
  'complete_wash',
  'press',
  'ready',
  'deliver',
  'mark_missing',
  'mark_damaged',
  'retire',
] as const

export type ScanAction = (typeof SCAN_ACTION_VALUES)[number]

/** Hotel/shop client side: outbound and exceptions. `receive` belongs to the
 *  laundry's inbound step and is never offered to a client session. */
export const HOTEL_SIDE_ACTIONS: readonly ScanAction[] = [
  'collect',
  'linen_out',
  'confirm_receipt',
  'mark_missing',
  'mark_damaged',
]

/** Laundry staff side: processing + delivery + retire + exceptions. */
export const LAUNDRY_SIDE_ACTIONS: readonly ScanAction[] = [
  'receive',
  'start_wash',
  'complete_wash',
  'press',
  'ready',
  'deliver',
  'restock',
  'retire',
  'mark_missing',
  'mark_damaged',
]

/** Allowed on both sides regardless of the side-specific lists. */
export const SCAN_EXCEPTION_ACTIONS: readonly ScanAction[] = [
  'mark_missing',
  'mark_damaged',
]

const HOTEL_ROLES = new Set([
  'HOTEL_ADMIN',
  'HOTEL_MANAGER',
  'HOTEL_STAFF',
  'SHOP_ADMIN',
  'SHOP_MANAGER',
  'SHOP_STAFF',
])
const LAUNDRY_ROLES = new Set([
  'ADMIN',
  'MANAGER',
  'STAFF',
  'LAUNDRY_ADMIN',
  'LAUNDRY_MANAGER',
  'LAUNDRY_STAFF',
])

export interface ScanSupportSessionLike {
  kind: 'laundry' | 'hotel' | 'shop'
  laundryId?: string
  entityId?: string
}

export type ScanSupportState = boolean | ScanSupportSessionLike | null | undefined

function supportKind(support: ScanSupportState): 'none' | 'laundry' | 'entity' {
  if (!support) return 'none'
  if (typeof support === 'boolean') return support ? 'laundry' : 'none'
  return support.kind === 'laundry' ? 'laundry' : 'entity'
}

function isEntitySupport(support: ScanSupportState): boolean {
  if (!support || typeof support === 'boolean') return false
  return support.kind === 'hotel' || support.kind === 'shop'
}

/**
 * Derive the scan side for a session. Fail closed: unknown/ambiguous sessions
 * are denied by returning 'unknown'.
 */
export function getScanSide(
  user: User | null | undefined,
  support: ScanSupportState = false,
): ScanSide {
  if (!user) return 'unknown'

  // Platform admins override both sides, including when operating in laundry
  // support. They are never treated as a restricted hotel/laundry side.
  if (isPlatformAdmin(user)) return 'platform'

  // Entity support tokens are scoped to a hotel/shop.
  if (isEntitySupport(support)) return 'hotel'

  const role = roleOf(user)
  if (HOTEL_ROLES.has(role)) return 'hotel'

  // Laundry support is an explicit laundry-side operating mode.
  if (supportKind(support) === 'laundry') return 'laundry'

  if (LAUNDRY_ROLES.has(role)) return 'laundry'

  // A tenant session with a laundry claim but an unfamiliar role is still a
  // laundry-side session; denying it would break legitimate custom roles.
  // Only truly unknown sessions with no side signal are denied.
  if (user.laundry_id || (Array.isArray(user.laundries) && user.laundries.length > 0)) {
    return 'laundry'
  }

  return 'unknown'
}

export function normalizeScanAction(action: string | null | undefined): string {
  return String(action ?? '').trim().toLowerCase()
}

export function isScanActionAllowed(side: ScanSide, action: string): boolean {
  const normalized = normalizeScanAction(action)
  if (!normalized) return false
  // Unknown action names are rejected for every side, including platform
  // operators: the backend vocabulary is the only source of truth.
  if (!(SCAN_ACTION_VALUES as readonly string[]).includes(normalized)) return false
  if (side === 'platform') return true
  if (side === 'unknown') return false

  if ((SCAN_EXCEPTION_ACTIONS as readonly string[]).includes(normalized)) return true

  if (side === 'hotel') return (HOTEL_SIDE_ACTIONS as readonly string[]).includes(normalized)
  if (side === 'laundry') return (LAUNDRY_SIDE_ACTIONS as readonly string[]).includes(normalized)
  return false
}

export function getAllowedScanActions(
  user: User | null | undefined,
  support: ScanSupportState = false,
): string[] {
  const side = getScanSide(user, support)
  if (side === 'platform') return [...SCAN_ACTION_VALUES]
  if (side === 'hotel') return [...HOTEL_SIDE_ACTIONS]
  if (side === 'laundry') return [...LAUNDRY_SIDE_ACTIONS]
  return []
}

export function canPerformScanAction(
  user: User | null | undefined,
  action: string,
  support: ScanSupportState = false,
): boolean {
  return isScanActionAllowed(getScanSide(user, support), action)
}

export function assertScanActionAllowed(
  user: User | null | undefined,
  action: string,
  support: ScanSupportState = false,
): void {
  const normalized = normalizeScanAction(action)
  if (!canPerformScanAction(user, normalized, support)) {
    const side = getScanSide(user, support)
    throw new Error(
      side === 'unknown'
        ? 'Scan action denied: unknown session side'
        : `Scan action "${normalized}" is not allowed for ${side} sessions`,
    )
  }
}

/** Filter server-provided transitions (`action`) or UI option lists (`value`)
 *  to the actions the session may use. The input object shape is preserved. */
export function filterAllowedScanActions<
  T extends { action?: string; value?: string },
>(
  items: readonly T[],
  user: User | null | undefined,
  support: ScanSupportState = false,
): T[] {
  const side = getScanSide(user, support)
  return items.filter((item) =>
    isScanActionAllowed(side, item.action ?? item.value ?? ''),
  )
}

export function isHotelSide(user: User | null | undefined, support: ScanSupportState = false): boolean {
  return getScanSide(user, support) === 'hotel'
}

export function isLaundrySide(user: User | null | undefined, support: ScanSupportState = false): boolean {
  const side = getScanSide(user, support)
  return side === 'laundry' || side === 'platform'
}
