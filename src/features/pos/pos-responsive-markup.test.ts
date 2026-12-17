import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * No DOM layout engine is installed, so the responsive header contract is
 * checked against the stylesheet source (the same approach as the linen
 * phone-layout markup test). The counter header must never let the action
 * cluster overlap the tab bar, squeeze the brand to nothing, or push the
 * whole page sideways.
 */
const read = (name: string) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8')
const CSS = read('./pos.css')
const PAGE = read('./pages/pos-page.tsx')

/** Return the first @media block whose header matches `header`, braces balanced. */
function mediaBlock(header: string): string {
  const start = CSS.indexOf(header)
  expect(start, `missing ${header}`).toBeGreaterThanOrEqual(0)
  let depth = 0
  for (let index = start; index < CSS.length; index += 1) {
    if (CSS[index] === '{') depth += 1
    else if (CSS[index] === '}') {
      depth -= 1
      if (depth === 0) return CSS.slice(start, index + 1)
    }
  }
  throw new Error(`unterminated ${header}`)
}

function rule(block: string, selector: string): string {
  const start = block.indexOf(`${selector} {`)
  expect(start, `missing ${selector}`).toBeGreaterThanOrEqual(0)
  return block.slice(start, block.indexOf('}', start))
}

describe('POS counter header stays usable at every width', () => {
  it('lets the action cluster wrap instead of overlapping the tab bar', () => {
    expect(rule(CSS, '.pos-page__actions')).toContain('flex-wrap: wrap')
  })

  it('stacks the header below 1080px so the brand is never squeezed out', () => {
    const block = mediaBlock('@media (max-width: 1080px)')
    expect(rule(block, '.pos-page__top')).toContain('grid-template-columns: minmax(0, 1fr)')
    expect(rule(block, '.pos-page__tabs')).toContain('grid-row: auto')
    expect(rule(block, '.pos-page__actions')).toContain('justify-content: flex-start')
  })

  it('keeps the print-size buttons inside a phone viewport', () => {
    const block = mediaBlock('@media (max-width: 520px)')
    const sizes = rule(block, '.pos-print-sizes')
    expect(sizes).toContain('max-width: 100%')
    expect(sizes).toContain('overflow-x: auto')
  })

  it('tags the print-size control so the phone rule applies to it', () => {
    expect(PAGE).toContain('className="pos-print-sizes ')
    expect(PAGE).toContain('aria-label="Receipt print size"')
  })
})
