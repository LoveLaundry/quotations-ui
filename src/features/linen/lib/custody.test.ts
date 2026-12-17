import { describe, expect, it } from 'vitest'
import { CUSTODY_META, custodyOf } from './custody'

describe('custodyOf', () => {
 it('keeps hotel-held pieces with the hotel', () => {
  for (const status of ['IN_STOCK', 'AT_CLIENT']) {
   expect(custodyOf(status)).toBe('hotel')
  }
 })

 it('keeps in-process and delivered pieces with the laundry', () => {
  for (const status of ['COLLECTED', 'AT_LAUNDRY', 'WASHING', 'DRYING', 'PRESSING', 'READY', 'DELIVERED']) {
   expect(custodyOf(status)).toBe('laundry')
  }
 })

 it('flags missing and damaged pieces as exceptions', () => {
  for (const status of ['MISSING', 'DAMAGED']) {
   expect(custodyOf(status)).toBe('exception')
  }
 })

 it('marks retired pieces as retired', () => {
  expect(custodyOf('RETIRED')).toBe('retired')
 })

 it('is unknown for empty or unrecognised statuses', () => {
  expect(custodyOf()).toBe('unknown')
  expect(custodyOf(null)).toBe('unknown')
  expect(custodyOf('')).toBe('unknown')
  expect(custodyOf('SOMETHING_ELSE')).toBe('unknown')
 })

 it('ignores case and surrounding whitespace', () => {
  expect(custodyOf('in_stock')).toBe('hotel')
  expect(custodyOf('At_Client')).toBe('hotel')
  expect(custodyOf('washing')).toBe('laundry')
  expect(custodyOf('missing')).toBe('exception')
  expect(custodyOf('Retired')).toBe('retired')
  expect(custodyOf(' unknown ')).toBe('unknown')
 })
})

describe('CUSTODY_META', () => {
 it('labels and tones every custody group', () => {
  expect(CUSTODY_META).toEqual({
   hotel: { label: 'With hotel', tone: 'success' },
   laundry: { label: 'With laundry', tone: 'warning' },
   exception: { label: 'Exception', tone: 'danger' },
   retired: { label: 'Retired', tone: 'neutral' },
   unknown: { label: 'Unknown', tone: 'neutral' },
  })
 })
})
