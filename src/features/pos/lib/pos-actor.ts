export const POS_ACTOR_FALLBACK = 'POS operator'

export interface PosActorSource {
  user_name?: string | null
  email?: string | null
  auth_id?: string | null
  id?: string | null
}

function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Attribution must never be blank and must never be invented from the
 * current viewer. A stored actor is used verbatim (trimmed); anything
 * missing/blank/non-string is reported as the generic operator fallback.
 */
export function normalisePosActor(actor: unknown): string {
  return trimmed(actor) || POS_ACTOR_FALLBACK
}

/**
 * Resolve the POS audit/collection actor from the signed-in user.
 * Precedence preserves the existing POS behaviour (display name, then
 * email) and only then falls back to stable account identifiers.
 */
export function resolvePosActor(user: PosActorSource | null | undefined): string {
  if (!user) return POS_ACTOR_FALLBACK
  return (
    trimmed(user.user_name) ||
    trimmed(user.email) ||
    trimmed(user.auth_id) ||
    trimmed(user.id) ||
    POS_ACTOR_FALLBACK
  )
}
