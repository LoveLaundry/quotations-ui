export interface PosOrganizationSource {
  laundry_id?: string | null
}

function normalized(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/**
 * Organization scope for persisted POS state.
 *
 * In this system the organization a POS session operates for is the active
 * laundry: the bill service derives it from the signed-in user's claims
 * (`resolve_laundry_id` in `bill_service/tenancy.py`, never from a request
 * body). The POS therefore scopes its browser-persisted draft and
 * held carts by that same identifier — mirroring `cacheScopeFor` in
 * `src/cache/scope.ts`, which keeps tenant data in per-laundry databases —
 * so switching laundry (or signing in as another organization's operator
 * on a shared terminal) can never replay one organization's in-progress
 * order into another.
 *
 * A session with no active laundry gets an empty scope. Its storage keys
 * form their own bucket that no real laundry can collide with, and the
 * pre-scoping unscoped keys are deliberately never read back: there is no
 * way to know which organization an old unscoped draft belonged to.
 */
export function resolvePosOrganizationScope(
  user: PosOrganizationSource | null | undefined,
): string {
  return normalized(user?.laundry_id)
}

function scopedStorageKey(prefix: string, scope: string): string {
  const organization = normalized(scope)
  return organization ? `${prefix}:${encodeURIComponent(organization)}` : `${prefix}:`
}

export function posDraftStorageKey(organizationScope: string): string {
  return scopedStorageKey('ll-pos-draft-v1', organizationScope)
}

export function posHeldCartsStorageKey(organizationScope: string): string {
  return scopedStorageKey('ll-pos-held-carts-v1', organizationScope)
}
