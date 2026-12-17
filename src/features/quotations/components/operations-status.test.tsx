import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  DELIVERY_STATUSES,
  GATE_PASS_STATUSES,
  DeliveryStatusPill,
  GatePassStatusPill,
  type DeliveryStatus,
} from './operations-status'

/**
 * A status pill must never paint its label in its own background colour:
 * same token for both means 1:1 contrast and an empty-looking pill.
 */
function pillColors(html: string): { background: string; color: string } {
  const style = /style="([^"]*)"/.exec(html)?.[1] ?? ''
  const background = /background:\s*([^;]+)/.exec(style)?.[1]?.trim() ?? ''
  const color = /(?:^|;)\s*color:\s*([^;]+)/.exec(style)?.[1]?.trim() ?? ''
  return { background, color }
}

describe('gate pass status pill', () => {
  it.each(Object.keys(GATE_PASS_STATUSES))('%s stays readable', status => {
    const html = renderToStaticMarkup(createElement(GatePassStatusPill, { status }))
    const { background, color } = pillColors(html)
    expect(html).toContain(GATE_PASS_STATUSES[status].label)
    expect(background).not.toBe('')
    expect(color).not.toBe('')
    expect(color).not.toBe(background)
  })
})

describe('delivery status pill', () => {
  it.each(Object.keys(DELIVERY_STATUSES))('%s stays readable', status => {
    const html = renderToStaticMarkup(
      createElement(DeliveryStatusPill, { status: status as DeliveryStatus }),
    )
    const { background, color } = pillColors(html)
    expect(html).toContain(DELIVERY_STATUSES[status as DeliveryStatus].label)
    expect(background).not.toBe('')
    expect(color).not.toBe('')
    expect(color).not.toBe(background)
  })
})
