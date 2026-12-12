import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import {
  posDraftStorageKey,
  posHeldCartsStorageKey,
  resolvePosOrganizationScope,
} from './pos-org-scope'

// Checklist 0005 (organization scoping): persisted POS state is scoped to
// the signed-in user's active laundry — the same identifier the bill
// service resolves from the session claims (`resolve_laundry_id`) — so one
// organization's draft/held carts can never surface in another's POS.

it('resolves the organization scope from the active laundry, normalized', () => {
  expect(resolvePosOrganizationScope({ laundry_id: 'Laundry-A' })).toBe('laundry-a')
  expect(resolvePosOrganizationScope({ laundry_id: '  laundry-b  ' })).toBe('laundry-b')
  expect(resolvePosOrganizationScope({ laundry_id: 'lovelaundry' })).toBe('lovelaundry')
})

it('fails closed to an empty scope when there is no active laundry', () => {
  expect(resolvePosOrganizationScope(null)).toBe('')
  expect(resolvePosOrganizationScope(undefined)).toBe('')
  expect(resolvePosOrganizationScope({})).toBe('')
  expect(resolvePosOrganizationScope({ laundry_id: null })).toBe('')
  expect(resolvePosOrganizationScope({ laundry_id: '   ' })).toBe('')
})

it('keys draft storage per organization: distinct across, stable within', () => {
  expect(posDraftStorageKey('laundry-a')).toBe('ll-pos-draft-v1:laundry-a')
  expect(posDraftStorageKey('laundry-a')).toBe(posDraftStorageKey(' LAUNDRY-A '))
  expect(posDraftStorageKey('laundry-a')).not.toBe(posDraftStorageKey('laundry-b'))
  expect(posDraftStorageKey('laundry-a')).not.toBe(posDraftStorageKey('lovelaundry'))
})

it('keys held-cart storage per organization, separately from the draft', () => {
  expect(posHeldCartsStorageKey('laundry-a')).toBe('ll-pos-held-carts-v1:laundry-a')
  expect(posHeldCartsStorageKey('laundry-a')).toBe(posHeldCartsStorageKey('laundry-a'))
  expect(posHeldCartsStorageKey('laundry-a')).not.toBe(posHeldCartsStorageKey('laundry-b'))
  expect(posHeldCartsStorageKey('laundry-a')).not.toBe(posDraftStorageKey('laundry-a'))
})

it('the no-laundry bucket never collides with any organization bucket', () => {
  const draftless = posDraftStorageKey('')
  for (const scope of ['laundry-a', 'lovelaundry', 'unscoped', 'none', '__unscoped__']) {
    expect(posDraftStorageKey(scope)).not.toBe(draftless)
    expect(posHeldCartsStorageKey(scope)).not.toBe(posHeldCartsStorageKey(''))
  }
  // The legacy global keys are never produced: nothing migrates an old
  // unscoped draft (whose organization is unknowable) into a scoped bucket.
  expect(posDraftStorageKey('laundry-a')).not.toBe('ll-pos-draft-v1')
  expect(posHeldCartsStorageKey('laundry-a')).not.toBe('ll-pos-held-carts-v1')
})

it('encodes scopes so distinct organizations cannot alias each other', () => {
  expect(posDraftStorageKey('a:b')).not.toBe(posDraftStorageKey('a'))
  expect(posDraftStorageKey('a/b')).not.toBe(posDraftStorageKey('a'))
  expect(posDraftStorageKey('a b')).not.toBe(posDraftStorageKey('a%20b'))
})

it('POS page persists only under organization-scoped keys, remounted per scope', () => {
  const page = readFileSync(
    resolve(process.cwd(), 'src/features/pos/pages/pos-page.tsx'),
    'utf8',
  )
  expect(page).toContain('resolvePosOrganizationScope(user)')
  expect(page).toContain('posDraftStorageKey(organizationScope)')
  expect(page).toContain('posHeldCartsStorageKey(organizationScope)')
  // A laundry switch while the POS is open remounts the workspace so no
  // draft state from the previous organization can be carried over.
  expect(page).toContain('<PosPageInner key={organizationScope} />')
  expect(page).not.toContain("usePersistentState<PosDraft>('ll-pos-draft-v1'")
  expect(page).not.toContain("usePersistentState<PosDraft[]>('ll-pos-held-carts-v1'")
})
