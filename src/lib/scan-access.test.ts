import { describe, expect, it } from 'vitest'
import type { User } from '../types/auth'
import {
  canPerformScanAction,
  getAllowedScanActions,
  getScanSide,
  filterAllowedScanActions,
} from './scan-access'

function user(overrides: Partial<User> = {}): User {
  return {
    id: 'u-1',
    user_name: 'tester',
    auth_id: 'tester',
    role_id: 'STAFF',
    status: 'ACTIVE',
    ...overrides,
  }
}

describe('scan access policy', () => {
  it('lets laundry staff run laundry actions but not the hotel outbound scan', () => {
    const session = user({ role_id: 'STAFF', laundry_id: 'laundry-1' })
    expect(getScanSide(session)).toBe('laundry')
    expect(canPerformScanAction(session, 'receive')).toBe(true)
    expect(canPerformScanAction(session, 'linen_out')).toBe(false)
    expect(canPerformScanAction(session, 'mark_damaged')).toBe(true)
  })

  it('lets hotel clients run only hotel outbound and exception scans', () => {
    const session = user({ role_id: 'HOTEL_MANAGER' })
    expect(getScanSide(session)).toBe('hotel')
    const actions = getAllowedScanActions(session)
    expect(actions).toContain('linen_out')
    expect(actions).not.toContain('receive')
    expect(actions).not.toContain('start_wash')
  })

  it('scopes hotel support sessions to the hotel side', () => {
    const session = user({ role_id: 'ADMIN' })
    const support = { kind: 'hotel' as const, entityId: 'hotel-1' }
    expect(getScanSide(session, support)).toBe('hotel')
    expect(canPerformScanAction(session, 'linen_out', support)).toBe(true)
    expect(canPerformScanAction(session, 'start_wash', support)).toBe(false)
  })

  it('lets platform admins override either side', () => {
    const session = user({ role_id: 'PLATFORM_ADMIN', platform_admin: true })
    expect(getScanSide(session)).toBe('platform')
    for (const action of getAllowedScanActions(session)) {
      expect(canPerformScanAction(session, action)).toBe(true)
    }
  })

  it('fails closed on unknown sessions and unknown actions', () => {
    const unknown = user({ role_id: 'VISITOR' })
    expect(getScanSide(unknown)).toBe('unknown')
    expect(getAllowedScanActions(unknown)).toHaveLength(0)
    expect(canPerformScanAction(unknown, 'linen_out')).toBe(false)

    const platform = user({ role_id: 'PLATFORM_ADMIN', platform_admin: true })
    expect(canPerformScanAction(platform, 'not_an_action')).toBe(false)
  })

  it('filters UI option lists without changing their shape', () => {
    const options = [
      { value: 'linen_out', label: 'Linen Out', color: 'red' },
      { value: 'receive', label: 'Receive', color: 'blue' },
    ]
    const hotel = user({ role_id: 'HOTEL_STAFF' })
    expect(filterAllowedScanActions(options, hotel).map((o) => o.value)).toEqual([
      'linen_out',
    ])
  })
})
