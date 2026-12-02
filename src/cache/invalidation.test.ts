import { describe, expect, it } from 'vitest'
import { RESOURCE_KEYS } from './invalidation'
import { DELIVERY_DEPENDENT_KEYS } from '../features/quotations/hooks/useGatePasses'

describe('gate-pass and daily-sheet invalidation links', () => {
 it('refreshes monthly and today-sheet views after gate-pass or delivery writes', () => {
  expect(DELIVERY_DEPENDENT_KEYS).toContainEqual(['monthly'])
  expect(DELIVERY_DEPENDENT_KEYS).toContainEqual(['today-sheet'])
 })

 it('refreshes daily sheets and operational lists after monthly writes', () => {
  expect(RESOURCE_KEYS.monthly).toContain('today-sheet')
  expect(RESOURCE_KEYS.monthly).toContain('gatepasses')
  expect(RESOURCE_KEYS.monthly).toContain('deliveries')
  expect(RESOURCE_KEYS.gatepasses).toContain('today-sheet')
  expect(RESOURCE_KEYS.gatepasses).toContain('monthly')
  expect(RESOURCE_KEYS.returns).toContain('today-sheet')
  expect(RESOURCE_KEYS.returns).toContain('gatepasses')
 })
})
