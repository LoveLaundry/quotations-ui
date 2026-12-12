import { describe, expect, it } from 'vitest'
import type { PosDraft } from '../types'
import {
  POS_ACTOR_FALLBACK,
  normalisePosActor,
  resolvePosActor,
} from './pos-actor'
import {
  buildMeta,
  emptyDraft,
  normaliseMeta,
  parsePosNotes,
  serialisePosNotes,
  withAudit,
} from './pos'

describe('0006 actor attribution: resolvePosActor', () => {
  it('prefers the trimmed display name, then email, then account ids', () => {
    expect(resolvePosActor({ user_name: '  Nimal Perera ', email: 'nimal@example.test', auth_id: 'auth-1', id: 'user-1' })).toBe('Nimal Perera')
    expect(resolvePosActor({ user_name: '   ', email: '  nimal@example.test ', auth_id: 'auth-1' })).toBe('nimal@example.test')
    expect(resolvePosActor({ user_name: '', email: null, auth_id: ' auth-1 ', id: 'user-1' })).toBe('auth-1')
    expect(resolvePosActor({ id: 'user-1' })).toBe('user-1')
  })

  it('falls back to the generic operator when no usable identity exists', () => {
    expect(resolvePosActor(null)).toBe(POS_ACTOR_FALLBACK)
    expect(resolvePosActor(undefined)).toBe(POS_ACTOR_FALLBACK)
    expect(resolvePosActor({})).toBe(POS_ACTOR_FALLBACK)
    expect(resolvePosActor({ user_name: '  ', email: '', auth_id: ' ', id: '' })).toBe(POS_ACTOR_FALLBACK)
    expect(resolvePosActor({ user_name: 42 } as unknown as { user_name: string })).toBe(POS_ACTOR_FALLBACK)
  })

  it('normalisePosActor trims and rejects blank/non-string actors', () => {
    expect(normalisePosActor('  Kasun ')).toBe('Kasun')
    expect(normalisePosActor('')).toBe(POS_ACTOR_FALLBACK)
    expect(normalisePosActor('   ')).toBe(POS_ACTOR_FALLBACK)
    expect(normalisePosActor(undefined)).toBe(POS_ACTOR_FALLBACK)
    expect(normalisePosActor(null)).toBe(POS_ACTOR_FALLBACK)
    expect(normalisePosActor(7)).toBe(POS_ACTOR_FALLBACK)
  })
})

describe('0006 actor attribution: audit + collection persistence', () => {
  it('withAudit never writes a blank actor and trims action/detail', () => {
    const base = normaliseMeta(undefined)
    const blank = withAudit(base, '   ', '  Order created ', '  1 line saved ')
    expect(blank.audit[0].actor).toBe(POS_ACTOR_FALLBACK)
    expect(blank.audit[0].action).toBe('Order created')
    expect(blank.audit[0].detail).toBe('1 line saved')
    expect(blank.audit[0].id).toBeTruthy()
    expect(blank.audit[0].at).toBeTruthy()

    const named = withAudit(base, '  Nimal Perera ', 'Order created', '1 line saved')
    expect(named.audit[0].actor).toBe('Nimal Perera')
  })

  it('withAudit sanitises pre-existing blank-actor entries instead of carrying them forward', () => {
    const legacy = normaliseMeta({
      audit: [{ id: 'a1', at: '2026-12-01T00:00:00.000Z', actor: '  ', action: 'Order created', detail: 'legacy' }],
    })
    // normaliseMeta already attributes the legacy entry to the generic fallback
    expect(legacy.audit[0].actor).toBe(POS_ACTOR_FALLBACK)
    const next = withAudit(legacy, 'Kasun', 'Order updated', 'resaved')
    expect(next.audit[0].actor).toBe('Kasun')
    expect(next.audit[1].actor).toBe(POS_ACTOR_FALLBACK)
  })

  it('normaliseMeta attributes legacy entries to the fallback, preserves valid actors, drops non-objects', () => {
    const meta = normaliseMeta({
      audit: [
        { id: 'a1', at: '2026-12-01', actor: '  Nimal ', action: 'Saved', detail: 'ok' },
        { id: 'a2', at: '2026-12-01', actor: '', action: 'Saved', detail: 'blank actor' },
        { id: 'a3', at: '2026-12-01', action: 'Saved', detail: 'missing actor' },
        'corrupt',
      ],
      collections: [
        { id: 'c1', receiptNo: 'COL-1', at: '2026-12-01', by: '  Kasun ', lines: [{ lineId: 'l1', itemName: 'Shirt', quantity: 1 }] },
        { id: 'c2', receiptNo: 'COL-2', at: '2026-12-01', by: ' ', lines: [] },
      ],
    } as unknown as Parameters<typeof normaliseMeta>[0])
    expect(meta.audit).toHaveLength(3)
    expect(meta.audit[0].actor).toBe('Nimal')
    expect(meta.audit[1].actor).toBe(POS_ACTOR_FALLBACK)
    expect(meta.audit[2].actor).toBe(POS_ACTOR_FALLBACK)
    expect(meta.collections[0].by).toBe('Kasun')
    expect(meta.collections[1].by).toBe(POS_ACTOR_FALLBACK)
  })

  it('buildMeta sanitises actor attribution at the persistence boundary', () => {
    const draft: PosDraft = {
      ...emptyDraft(),
      meta: normaliseMeta({
        audit: [{ id: 'a1', at: '2026-12-01', actor: '\t', action: 'Saved', detail: 'x' }],
        collections: [{ id: 'c1', receiptNo: 'COL-1', at: '2026-12-01', by: '', lines: [] }],
      }),
    }
    const built = buildMeta(draft, 0)
    expect(built.audit[0].actor).toBe(POS_ACTOR_FALLBACK)
    expect(built.collections[0].by).toBe(POS_ACTOR_FALLBACK)
  })

  it('round-trips through notes without losing or inventing attribution', () => {
    const meta = normaliseMeta({
      audit: [{ id: 'a1', at: '2026-12-01', actor: '  ', action: 'Order created', detail: '1 line saved' }],
    })
    const parsed = parsePosNotes(serialisePosNotes('handle with care', meta))
    expect(parsed.meta?.audit[0].actor).toBe(POS_ACTOR_FALLBACK)
    expect(parsed.meta?.audit[0].action).toBe('Order created')

    const named = withAudit(normaliseMeta(undefined), resolvePosActor({ user_name: ' Nimal ', email: 'n@example.test' }), 'Order created', '1 line saved')
    const reparsed = parsePosNotes(serialisePosNotes('', named))
    expect(reparsed.meta?.audit[0].actor).toBe('Nimal')
  })
})
