import type { PosAuditEntry } from '../types'
import { normalisePosActor } from './pos-actor'

/**
 * 0007 audit log (POS notes trail).
 *
 * The POS audit trail lives inside the bill's serialised POS meta
 * (`PosOrderMeta.audit`), newest first. This module is the single
 * normalisation/append boundary for that trail, mirroring the server-side
 * bill-service `log_audit` writer:
 *
 * - an entry needs an action: blank-action rows are meaningless audit
 *   records, so they are dropped on read (`normalisePosAuditEntries`) and
 *   refused on write (`appendPosAuditEntry` returns the cleaned existing
 *   trail unchanged instead of appending junk);
 * - ids must be unique: duplicate ids (double-written/retried entries)
 *   keep only the first (newest) occurrence, so the history panel's
 *   React keys stay unique and counts are not inflated;
 * - missing ids on legacy entries get a stable positional id
 *   (`audit-legacy-<index>`), the existing convention;
 * - the trail is bounded to the newest `POS_AUDIT_LIMIT` entries at every
 *   boundary (parse, build, append), not only when `withAudit` adds an
 *   entry — previously `buildMeta`/`normaliseMeta` could carry an
 *   unbounded legacy trail forever;
 * - actors are normalised via `normalisePosActor` (never blank, never
 *   re-attributed to the current viewer);
 * - timestamps are preserved verbatim (trimmed) even when missing/invalid
 *   so recorded history is not silently destroyed; the display helper
 *   renders those as `No timestamp recorded` instead of `Invalid Date`.
 */
export const POS_AUDIT_LIMIT = 100

// Monotonic suffix so two entries appended in the same millisecond (or with
// a colliding random draw) can never share an id — normalisePosAuditEntries
// dedupes by id, so a collision would silently drop a real audit entry.
let auditAppendCounter = 0

function metaText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
}

export function normalisePosAuditEntries(entries: unknown): PosAuditEntry[] {
  if (!Array.isArray(entries)) return []
  const seen = new Set<string>()
  return entries.flatMap((entry, index) => {
    if (!entry || typeof entry !== 'object') return []
    const raw = entry as Partial<PosAuditEntry>
    const action = metaText(raw.action)
    if (!action) return []
    const id = metaText(raw.id) || `audit-legacy-${index}`
    if (seen.has(id)) return []
    seen.add(id)
    return [{
      id,
      at: metaText(raw.at),
      actor: normalisePosActor(raw.actor),
      action,
      detail: metaText(raw.detail),
    }]
  }).slice(0, POS_AUDIT_LIMIT)
}

/**
 * Prepend a new audit entry to an (unnormalised) trail. A blank action is
 * refused: the cleaned existing trail is returned unchanged so no
 * meaningless row is ever written into the persisted notes meta.
 */
export function appendPosAuditEntry(
  entries: unknown,
  actor: unknown,
  action: unknown,
  detail: unknown,
): PosAuditEntry[] {
  const existing = normalisePosAuditEntries(entries)
  const cleanAction = metaText(action)
  if (!cleanAction) return existing
  auditAppendCounter += 1
  const entry: PosAuditEntry = {
    id: `audit-${Date.now()}-${auditAppendCounter}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    actor: normalisePosActor(actor),
    action: cleanAction,
    detail: metaText(detail),
  }
  return [entry, ...existing].slice(0, POS_AUDIT_LIMIT)
}

/** Locale label for a stored audit timestamp; never renders `Invalid Date`. */
export function posAuditTimestampLabel(at: unknown): string {
  const value = metaText(at)
  if (!value) return 'No timestamp recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'No timestamp recorded'
  return date.toLocaleString('en-LK')
}
