import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { canAccess, type AccessSpec } from '../../lib/access'
import type { User } from '../../types/auth'

const adminOnly: AccessSpec = { adminOnly: true }
const user = (role_id: string): User => ({ role_id, laundry_id: 'laundry-a' } as User)

it('ManagerRoute uses shared adminOnly guard', () => {
 const source = readFileSync(resolve(process.cwd(), 'src/components/layout/manager-route.tsx'), 'utf8')
 expect(source).toContain('AccessRoute')
 expect(source).toContain('spec={{ adminOnly: true }}')
})

it('checklist 0002: admin manager allowed; staff + unauthenticated rejected', () => {
 expect(canAccess(user('ADMIN'), adminOnly)).toBe(true)
 expect(canAccess(user('MANAGER'), adminOnly)).toBe(true)
 expect(canAccess(user('STAFF'), adminOnly)).toBe(false)
 expect(canAccess(user('HOTEL_ADMIN'), adminOnly)).toBe(false)
 expect(canAccess(user('SHOP_ADMIN'), adminOnly)).toBe(false)
 expect(canAccess(null, adminOnly)).toBe(false)
 expect(canAccess(undefined, adminOnly)).toBe(false)
})

it('checklist 0002: route disable override + path protection apply', () => {
 expect(canAccess(user('ADMIN'), adminOnly, false, { routePath: '/pos', disabledPaths: ['/pos'] })).toBe(false)
})
