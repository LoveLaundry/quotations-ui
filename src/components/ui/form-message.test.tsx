import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FormErrorSummary, FormMessage } from './form-message'

describe('FormErrorSummary', () => {
  it('renders nothing when there are no errors', () => {
    expect(renderToStaticMarkup(createElement(FormErrorSummary, { errors: [] }))).toBe('')
  })

  it('uses one shared container for a single error', () => {
    const html = renderToStaticMarkup(
      createElement(FormErrorSummary, { errors: ['Display name is required.'] }),
    )

    expect(html.match(/class="form-message form-message--danger"/g)).toHaveLength(1)
    expect(html).toContain('role="alert"')
    expect(html).toContain('aria-live="assertive"')
    expect(html).toContain('ERROR SUMMARY')
    expect(html).toContain('Fix 1 field before saving:')
    expect(html).toContain('Display name is required.')
    expect(html.match(/form-message__item/g)).toHaveLength(1)
    expect(html).not.toContain('bg-white')
  })

  it('lists multiple errors with aligned bullets and reads them as a list', () => {
    const html = renderToStaticMarkup(
      createElement(FormErrorSummary, {
        errors: ['Display name is required.', 'Use at least 8 characters.'],
      }),
    )

    expect(html).toContain('Fix 2 fields before saving:')
    expect(html).toContain('<ul class="form-message__list">')
    expect(html.match(/form-message__item/g)).toHaveLength(2)
    expect(html).toContain('Use at least 8 characters.')
    expect(html).toContain('form-message__bullet')
  })

  it('accepts a custom heading and title without changing the container', () => {
    const html = renderToStaticMarkup(
      createElement(FormErrorSummary, {
        errors: ['Unable to save this draft.'],
        heading: 'Save blocked',
        title: 'Review the form and try again:',
      }),
    )

    expect(html).toContain('Save blocked')
    expect(html).toContain('Review the form and try again:')
    expect(html).toContain('class="form-message form-message--danger"')
  })
})

describe('FormMessage', () => {
  it('supports the matched success, warning, and info treatments', () => {
    for (const tone of ['success', 'warning', 'info'] as const) {
      const html = renderToStaticMarkup(
        <FormMessage tone={tone} heading={tone} role="status">
          <p className="form-message__text">Saved.</p>
        </FormMessage>,
      )

      expect(html).toContain(`class="form-message form-message--${tone}"`)
      expect(html).toContain('role="status"')
      expect(html).toContain('Saved.')
    }
  })
})

describe('form message styling contract', () => {
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8')

  it('keeps the shared surface outside layered resets that repaint border and radius', () => {
    expect(css).toMatch(/\n\.form-message \{\n/)
    expect(css).toContain('.toast-custom, .form-message,')
  })

  it('uses one small radius and no nested painted children', () => {
    expect(css).toMatch(/\.form-message \{[^}]*border-radius: var\(--radius-xs\)/)
    expect(css).toMatch(/\.form-message__main,[^}]*background: transparent;/)
  })
})
