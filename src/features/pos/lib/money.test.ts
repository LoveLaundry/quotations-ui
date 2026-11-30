import { describe, expect, it } from 'vitest'
import { formatRs } from './pos'
import { fromPaisa, isMoney, roundMoney, toPaisa } from './money'

describe('shared money module', () => {
  it('rounds to two decimals without float artefacts', () => {
    expect(roundMoney(0.005)).toBe(0.01)
    expect(roundMoney(1.005)).toBe(1.01)
    expect(roundMoney(2.675)).toBe(2.68)
    expect(roundMoney(0)).toBe(0)
    expect(roundMoney(-0.004)).toBe(0)
  })

  it('converts major units to integer paisa and back', () => {
    expect(toPaisa(5255)).toBe(525500)
    expect(toPaisa(5255.5)).toBe(525550)
    expect(fromPaisa(525500)).toBe(5255)
    expect(fromPaisa(0)).toBe(0)
  })

  it('flags usable money values', () => {
    expect(isMoney(0)).toBe(true)
    expect(isMoney(5255.5)).toBe(true)
    expect(isMoney(Number.NaN)).toBe(false)
    expect(isMoney(-1)).toBe(false)
  })

  it('formats through the canonical LKR formatter', () => {
    expect(formatRs(5255)).toBe('LKR 5,255.00')
    expect(formatRs(0)).toBe('LKR 0.00')
  })
})
