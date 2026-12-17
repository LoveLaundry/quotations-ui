import { describe, expect, it } from 'vitest'
import {
  CUSTODY_META,
  custodyBreakdown,
  custodyOf,
  custodyOfAction,
  custodyTotals,
  custodyWarning,
  isCustodyHandover,
} from './custody'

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

describe('custodyOfAction', () => {
 it('maps hotel-side actions to the hotel', () => {
  for (const action of ['collect', 'linen_out', 'confirm_receipt']) {
   expect(custodyOfAction(action)).toBe('hotel')
  }
 })

 it('maps laundry-side actions to the laundry', () => {
  for (const action of ['restock', 'receive', 'start_wash', 'complete_wash', 'press', 'ready', 'deliver', 'retire']) {
   expect(custodyOfAction(action)).toBe('laundry')
  }
 })

 it('treats exception actions as neither side', () => {
  expect(custodyOfAction('mark_missing')).toBe('exception')
  expect(custodyOfAction('mark_damaged')).toBe('exception')
 })

 it('is unknown for empty or unrecognised actions and ignores case', () => {
  expect(custodyOfAction()).toBe('unknown')
  expect(custodyOfAction('')).toBe('unknown')
  expect(custodyOfAction('teleport')).toBe('unknown')
  expect(custodyOfAction(' Start_Wash ')).toBe('laundry')
 })
})

describe('custodyWarning', () => {
 it('warns when a laundry action meets a hotel-held piece', () => {
  expect(custodyWarning('start_wash', 'IN_STOCK')).toBe('This piece is still with the hotel')
  expect(custodyWarning('restock', 'AT_CLIENT')).toBe('This piece is still with the hotel')
 })

 it('warns when a hotel action meets a laundry-held piece', () => {
  expect(custodyWarning('confirm_receipt', 'WASHING')).toBe('This piece is still with the laundry')
  expect(custodyWarning('collect', 'READY')).toBe('This piece is still with the laundry')
 })

 it('stays quiet when the action and the piece are on the same side', () => {
  expect(custodyWarning('start_wash', 'AT_LAUNDRY')).toBeNull()
  expect(custodyWarning('collect', 'IN_STOCK')).toBeNull()
 })

 it('never warns for exception actions or unknown sides', () => {
  expect(custodyWarning('mark_missing', 'IN_STOCK')).toBeNull()
  expect(custodyWarning('mark_damaged', 'WASHING')).toBeNull()
  expect(custodyWarning('start_wash', 'SOMETHING_ELSE')).toBeNull()
  expect(custodyWarning('teleport', 'IN_STOCK')).toBeNull()
  expect(custodyWarning(undefined, undefined)).toBeNull()
 })

 it('does not warn for exception or retired pieces', () => {
  expect(custodyWarning('start_wash', 'MISSING')).toBeNull()
  expect(custodyWarning('collect', 'RETIRED')).toBeNull()
 })

 it('prefers the server-provided action custody over the local map', () => {
  // The catalogue can regroup an action; its custody wins.
  expect(custodyWarning('start_wash', 'IN_STOCK', 'laundry')).toBe('This piece is still with the hotel')
  expect(custodyWarning('collect', 'WASHING', 'hotel')).toBe('This piece is still with the laundry')
  expect(custodyWarning('start_wash', 'IN_STOCK', 'exception')).toBeNull()
  expect(custodyWarning('start_wash', 'IN_STOCK', 'unknown')).toBe('This piece is still with the hotel')
 })
})

describe('isCustodyHandover', () => {
 it('is true when the holder changes', () => {
  expect(isCustodyHandover('IN_STOCK', 'COLLECTED')).toBe(true)
  expect(isCustodyHandover('READY', 'IN_STOCK')).toBe(true)
  expect(isCustodyHandover('WASHING', 'MISSING')).toBe(true)
 })

 it('is false within one custody group', () => {
  expect(isCustodyHandover('IN_STOCK', 'AT_CLIENT')).toBe(false)
  expect(isCustodyHandover('AT_LAUNDRY', 'WASHING')).toBe(false)
  expect(isCustodyHandover('MISSING', 'DAMAGED')).toBe(false)
 })

 it('counts an unknown side as a change, like the history list', () => {
  expect(isCustodyHandover(undefined, 'IN_STOCK')).toBe(true)
  expect(isCustodyHandover('READY', null)).toBe(true)
  expect(isCustodyHandover(undefined, undefined)).toBe(false)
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

describe('custodyTotals', () => {
 it('counts every status into its custody group', () => {
  expect(custodyTotals({
   IN_STOCK: 2, AT_CLIENT: 1,
   WASHING: 3, DELIVERED: 1,
   MISSING: 1, RETIRED: 4,
   SOMETHING_ELSE: 2,
  })).toEqual({ hotel: 3, laundry: 4, exception: 1, retired: 4, unknown: 2 })
 })

 it('ignores zero and missing counts and always returns every group', () => {
  expect(custodyTotals({ IN_STOCK: 0, WASHING: undefined })).toEqual({
   hotel: 0, laundry: 0, exception: 0, retired: 0, unknown: 0,
  })
 })
})

describe('custodyBreakdown', () => {
 it('derives the distribution from the per-status counts when the server sends none', () => {
  expect(custodyBreakdown(undefined, { IN_STOCK: 1, READY: 2, DAMAGED: 1 })).toEqual({
   hotel: 1, laundry: 2, exception: 1, retired: 0, unknown: 0,
  })
 })

 it('prefers the server breakdown and fills only the groups it omitted', () => {
  expect(custodyBreakdown(
   { laundry: 9 },
   { IN_STOCK: 1, READY: 2, SOMETHING_ELSE: 3 },
  )).toEqual({ hotel: 1, laundry: 9, exception: 0, retired: 0, unknown: 3 })
 })
})
