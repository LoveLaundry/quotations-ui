/**
 * Shared money primitives for the Laundry POS (LKR).
 *
 * Single rounding rule: every monetary value is rounded to 2 decimal places
 * (major units, i.e. LKR) before it is used in totals, comparisons or display.
 * Internally amounts can be carried as integer paisa (1 LKR = 100 paisa) via
 * `toPaisa` / `fromPaisa` for storage and persistence.
 */

export const MONEY_DECIMALS = 2

/**
 * Round to `decimals` places using decimal-safe string rounding (avoids
 * binary float artefacts such as `1.005 * 100 → 100.49999…`).
 */
export function roundMoney(amount: number, decimals: number = MONEY_DECIMALS): number {
  const factor = 10 ** decimals
  const scaled = Number((Math.abs(amount) * factor).toPrecision(15))
  const rounded = Math.round(scaled) / factor
  const result = amount < 0 ? -rounded : rounded
  return Object.is(result, -0) ? 0 : result
}

/** Convert a major-unit amount (LKR) to integer paisa. */
export function toPaisa(amount: number): number {
  return Math.round(roundMoney(amount, MONEY_DECIMALS) * 100)
}

/** Convert integer paisa back to major-unit LKR. */
export function fromPaisa(paisa: number): number {
  return roundMoney(Math.round(paisa) / 100, MONEY_DECIMALS)
}

/** True when the value is a usable, finite money amount. */
export function isMoney(value: number): boolean {
  return Number.isFinite(value) && value >= 0
}
