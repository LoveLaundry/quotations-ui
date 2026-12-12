import { describe, expect, it, vi } from 'vitest'
import type { PosDraft } from '../types'
import {
  POS_AUDIT_LIMIT,
  appendPosAuditEntry,
  normalisePosAuditEntries,
  posAuditTimestampLabel,
} from './pos-audit'
import {
  buildMeta,
  emptyDraft,
  normaliseMeta,
  parsePosNotes,
  serialisePosNotes,
  withAudit,
} from './pos'
import { POS_ACTOR_FALLBACK } from './pos-actor'

const entry = (overrides: Record<string, unknown> = {}) => ({
  id: 'a1',
  at: '2026-12-01T09:00:00.000Z',
  actor: 'Nimal Perera',
  action: 'Order created',
  detail: '1 line saved',
  ...overrides,
})

describe('0007 audit log: appendPosAuditEntry / withAudit', () => {
  it('prepends a trimmed, attributed entry with a fresh id and ISO timestamp', () => {
    const trail = appendPosAuditEntry([entry()], '  Kasun Bandara ', '  Collection recorded ', '  COL-1: Shirt × 1 ')
    expect(trail).toHaveLength(2)
    expect(trail[0].actor).toBe('Kasun Bandara')
    expect(trail[0].action).toBe('Collection recorded')
    expect(trail[0].detail).toBe('COL-1: Shirt × 1')
    expect(trail[0].id).toBeTruthy()
    expect(Number.isNaN(Date.parse(trail[0].at))).toBe(false)
    expect(trail[1].id).toBe('a1')
  })

  it('withAudit keeps the existing POS API and writes through the same boundary', () => {
    const meta = withAudit(normaliseMeta(undefined), 'Nimal', 'Order created', '1 line saved')
    expect(meta.audit).toHaveLength(1)
    expect(meta.audit[0]).toMatchObject({ actor: 'Nimal', action: 'Order created', detail: '1 line saved' })
  })

  it('refuses a blank action instead of writing a meaningless audit row', () => {
    for (const blank of ['', '   ', null, undefined] as unknown[]) {
      const trail = appendPosAuditEntry([entry()], 'Nimal', blank, 'detail without an action')
      expect(trail).toHaveLength(1)
      expect(trail[0].id).toBe('a1')
    }
    const meta = withAudit(normaliseMeta(undefined), 'Nimal', '   ', 'nothing happened')
    expect(meta.audit).toHaveLength(0)
  })

  it('never leaves the actor blank on a written entry', () => {
    expect(appendPosAuditEntry([], '  ', 'Order created', 'x')[0].actor).toBe(POS_ACTOR_FALLBACK)
    expect(appendPosAuditEntry([], null, 'Order created', 'x')[0].actor).toBe(POS_ACTOR_FALLBACK)
  })

  it('never collides ids for rapid appends sharing a timestamp/random draw', () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1764585600000)
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    try {
      const first = appendPosAuditEntry([], 'Nimal', 'Order created', 'first')
      const second = appendPosAuditEntry(first, 'Nimal', 'Order updated', 'second')
      expect(second).toHaveLength(2)
      expect(second[0].id).not.toBe(second[1].id)
      expect(second[0].detail).toBe('second')
      expect(second[1].detail).toBe('first')
    } finally {
      nowSpy.mockRestore()
      randomSpy.mockRestore()
    }
  })

  it('bounds the trail to the newest POS_AUDIT_LIMIT entries when appending', () => {
    const legacy = Array.from({ length: POS_AUDIT_LIMIT + 5 }, (_, i) =>
      entry({ id: `a${i}`, action: `Action ${i}` }))
    const trail = appendPosAuditEntry(legacy, 'Nimal', 'Newest action', 'fresh')
    expect(trail).toHaveLength(POS_AUDIT_LIMIT)
    expect(trail[0].action).toBe('Newest action')
    expect(trail.at(-1)?.action).toBe(`Action ${POS_AUDIT_LIMIT - 2}`)
  })
})

describe('0007 audit log: normalisePosAuditEntries', () => {
  it('trims fields, preserves order/valid actors, and fills legacy ids', () => {
    const trail = normalisePosAuditEntries([
      entry({ id: '  a2 ', actor: '  Kasun ', action: '  Order updated ', detail: ' saved ' }),
      entry({ id: '', actor: '', action: 'Order created' }),
      'corrupt',
      null,
      { at: '2026-12-01', actor: 'Nimal', detail: 'no action field' },
    ])
    expect(trail).toHaveLength(2)
    expect(trail[0]).toMatchObject({ id: 'a2', actor: 'Kasun', action: 'Order updated', detail: 'saved' })
    expect(trail[1].id).toBe('audit-legacy-1')
    expect(trail[1].actor).toBe(POS_ACTOR_FALLBACK)
  })

  it('drops blank-action rows', () => {
    const trail = normalisePosAuditEntries([
      entry({ id: 'a1', action: '   ' }),
      entry({ id: 'a2', action: '' }),
      entry({ id: 'a3' }),
    ])
    expect(trail.map((row) => row.id)).toEqual(['a3'])
  })

  it('dedupes duplicate ids keeping the first (newest) occurrence', () => {
    const trail = normalisePosAuditEntries([
      entry({ id: 'dup', action: 'Order updated', detail: 'newest copy' }),
      entry({ id: 'dup', action: 'Order updated', detail: 'stale double-write' }),
      entry({ id: 'a9', action: 'Order created' }),
    ])
    expect(trail).toHaveLength(2)
    expect(trail[0].detail).toBe('newest copy')
    expect(trail[1].id).toBe('a9')
  })

  it('bounds an oversized legacy trail at the read boundary too', () => {
    const legacy = Array.from({ length: POS_AUDIT_LIMIT + 20 }, (_, i) =>
      entry({ id: `a${i}`, action: `Action ${i}` }))
    const trail = normalisePosAuditEntries(legacy)
    expect(trail).toHaveLength(POS_AUDIT_LIMIT)
    expect(trail[0].action).toBe('Action 0')
  })

  it('returns an empty trail for non-array payloads', () => {
    expect(normalisePosAuditEntries(undefined)).toEqual([])
    expect(normalisePosAuditEntries({})).toEqual([])
    expect(normalisePosAuditEntries('audit')).toEqual([])
  })
})

describe('0007 audit log: persistence boundaries apply the same rules', () => {
  it('normaliseMeta / buildMeta dedupe, drop blank actions and cap the trail', () => {
    const raw = [
      entry({ id: 'dup', action: 'Order updated', detail: 'newest copy' }),
      entry({ id: 'dup', action: 'Order updated', detail: 'stale copy' }),
      entry({ id: 'blank', action: ' ' }),
      ...Array.from({ length: POS_AUDIT_LIMIT + 10 }, (_, i) =>
        entry({ id: `x${i}`, action: `Action ${i}` })),
    ]
    const meta = normaliseMeta({ audit: raw } as never)
    expect(meta.audit).toHaveLength(POS_AUDIT_LIMIT)
    expect(meta.audit[0].detail).toBe('newest copy')

    const draft: PosDraft = { ...emptyDraft(), meta: normaliseMeta({ audit: raw } as never) }
    expect(buildMeta(draft, 0).audit).toHaveLength(POS_AUDIT_LIMIT)
  })

  it('round-trips a cleaned trail through the persisted notes meta', () => {
    const meta = withAudit(normaliseMeta(undefined), 'Nimal', 'Order created', '1 line saved')
    const parsed = parsePosNotes(serialisePosNotes('handle with care', meta))
    expect(parsed.meta?.audit).toHaveLength(1)
    expect(parsed.meta?.audit[0]).toMatchObject({ actor: 'Nimal', action: 'Order created', detail: '1 line saved' })
  })
})

describe('0007 audit log: posAuditTimestampLabel', () => {
  it('formats a valid stored timestamp for the panel locale', () => {
    const label = posAuditTimestampLabel('2026-12-01T09:00:00.000Z')
    expect(label).not.toBe('No timestamp recorded')
    expect(label).toContain('2026')
  })

  it('never renders Invalid Date for blank/corrupt legacy timestamps', () => {
    for (const bad of ['', '   ', 'not-a-date', null, undefined]) {
      expect(posAuditTimestampLabel(bad)).toBe('No timestamp recorded')
    }
  })
})
