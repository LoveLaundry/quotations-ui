import { describe, expect, it } from 'vitest'
import { formatBillNumber } from './bill-number'

describe('formatBillNumber includePrefix', () => {
 it('keeps the hotel-code prefix when includePrefix is true', () => {
 expect(formatBillNumber('RH-1001', true)).toBe('RH-1001')
 expect(formatBillNumber('RH-1001', true)).not.toBe(formatBillNumber('RH-1001', false))
 })

 it('strips a leading {CODE}- prefix when includePrefix is false', () => {
 expect(formatBillNumber('RH-1001', false)).toBe('1001')
 expect(formatBillNumber('HC-4242', false)).toBe('4242')
 })

 it('leaves legacy un-prefixed values untouched in both modes', () => {
 expect(formatBillNumber('1001', true)).toBe('1001')
 expect(formatBillNumber('1001', false)).toBe('1001')
 })

 it('handles empty / null values', () => {
 expect(formatBillNumber('', true)).toBe('')
 expect(formatBillNumber(null, false)).toBe('')
 expect(formatBillNumber(undefined, true)).toBe('')
 })
})
