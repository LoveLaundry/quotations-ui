import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { emptyDraft } from './pos'
import {
  isEditableKeyboardTarget,
  isPosKeypadTarget,
  posCustomerResultIndexAfterKey,
  resolvePosShortcut,
  type PosShortcutContext,
} from './pos-keyboard'
import { PosOrderWorkspace } from '../components/pos-order-workspace'

/**
 * 0012 keyboard access.
 *
 * Before this module the POS page intercepted F2/F4/F8/Escape/Ctrl+S/
 * Alt+1-3 unconditionally and only inside the on-screen keypad could
 * physical digits reach the targeted field. The resolver must now:
 * - fire nothing while a modal dialog is open (the dialog owns Escape);
 * - keep digits/Backspace/Escape native inside text fields/selects;
 * - not swallow F2 off the order tab (no product grid to focus);
 * - route digits/`.`/Backspace to the keypad target from any non-text
 *   focus (e.g. a field button selected by Tab+Enter), exactly once —
 *   presses inside the keypad stay with the keypad's own handler;
 * - keep the advertised accelerators: Ctrl/Cmd+S save, F4 amount paid,
 *   F8 hold, Alt+1/2/3 tab switch, Esc clear-entry;
 * - leave every other key (Tab, Enter, Space, letters) untouched so
 *   native keyboard navigation/activation is never preventDefault-ed.
 */

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const resolveKey = (key: string, context: PosShortcutContext = {}, modifiers: Record<string, boolean> = {}) =>
  resolvePosShortcut({ key, ...modifiers }, context)

describe('0012 keyboard access: save + function-key accelerators', () => {
  it('Ctrl/Cmd+S saves from anywhere outside a modal, including text fields', () => {
    expect(resolveKey('s', {}, { ctrlKey: true })).toEqual({ kind: 'save' })
    expect(resolveKey('S', { editableTarget: true }, { metaKey: true })).toEqual({ kind: 'save' })
    expect(resolveKey('s', { modalOpen: true }, { ctrlKey: true })).toBeNull()
    expect(resolveKey('s', {}, { ctrlKey: true, altKey: true })).toBeNull()
    expect(resolveKey('s', {}, { ctrlKey: true, repeat: true })).toBeNull()
    expect(resolveKey('s')).toBeNull()
  })

  it('F2 focuses the product grid only on the order tab, and is never swallowed elsewhere', () => {
    expect(resolveKey('F2', { tab: 'order' })).toEqual({ kind: 'focusProductGrid' })
    expect(resolveKey('F2', { tab: 'order', editableTarget: true })).toEqual({ kind: 'focusProductGrid' })
    expect(resolveKey('F2', { tab: 'attention' })).toBeNull()
    expect(resolveKey('F2', { tab: 'collection' })).toBeNull()
    expect(resolveKey('F2', {})).toBeNull()
    expect(resolveKey('F2', { tab: 'order', modalOpen: true })).toBeNull()
    expect(resolveKey('F2', { tab: 'order' }, { repeat: true })).toBeNull()
    expect(resolveKey('F2', { tab: 'order' }, { ctrlKey: true })).toBeNull()
  })

  it('F4 targets amount paid and F8 holds the cart, from any field, once per press', () => {
    expect(resolveKey('F4')).toEqual({ kind: 'focusAmountPaid' })
    expect(resolveKey('F4', { editableTarget: true })).toEqual({ kind: 'focusAmountPaid' })
    expect(resolveKey('F8')).toEqual({ kind: 'holdCart' })
    expect(resolveKey('F8', { editableTarget: true })).toEqual({ kind: 'holdCart' })
    expect(resolveKey('F4', { modalOpen: true })).toBeNull()
    expect(resolveKey('F8', { modalOpen: true })).toBeNull()
    expect(resolveKey('F4', {}, { repeat: true })).toBeNull()
    expect(resolveKey('F8', {}, { repeat: true })).toBeNull()
    expect(resolveKey('F8', {}, { altKey: true })).toBeNull()
  })
})

describe('0012 keyboard access: tab switching', () => {
  it('Alt+1-4 switch tabs; combined or out-of-range chords are untouched', () => {
    expect(resolveKey('1', {}, { altKey: true })).toEqual({ kind: 'switchTab', tab: 'order' })
    expect(resolveKey('2', { editableTarget: true }, { altKey: true })).toEqual({ kind: 'switchTab', tab: 'attention' })
    expect(resolveKey('3', {}, { altKey: true })).toEqual({ kind: 'switchTab', tab: 'collection' })
    expect(resolveKey('4', {}, { altKey: true })).toEqual({ kind: 'switchTab', tab: 'summary' })
    expect(resolveKey('5', {}, { altKey: true })).toBeNull()
    expect(resolveKey('1', {}, { altKey: true, ctrlKey: true })).toBeNull()
    expect(resolveKey('1', {}, { altKey: true, metaKey: true })).toBeNull()
    expect(resolveKey('1', { modalOpen: true }, { altKey: true })).toBeNull()
    expect(resolveKey('1', {}, { altKey: true, repeat: true })).toBeNull()
  })
})

describe('0012 keyboard access: physical keypad keys reach the targeted field', () => {
  it('digits, decimal and Backspace feed the keypad target from non-text focus', () => {
    expect(resolveKey('5')).toEqual({ kind: 'keypadKey', key: '5' })
    expect(resolveKey('0')).toEqual({ kind: 'keypadKey', key: '0' })
    expect(resolveKey('.')).toEqual({ kind: 'keypadKey', key: '.' })
    expect(resolveKey('Backspace')).toEqual({ kind: 'keypadKey', key: '⌫' })
    // A field button focused by keyboard is exactly this case.
    expect(resolveKey('7', { editableTarget: false, insideKeypad: false, tab: 'order' }))
      .toEqual({ kind: 'keypadKey', key: '7' })
    // Held-key repeat keeps appending, matching the keypad's own handler.
    expect(resolveKey('5', {}, { repeat: true })).toEqual({ kind: 'keypadKey', key: '5' })
  })

  it('never hijacks typing: digits/Backspace in an editable element stay native', () => {
    const typing: PosShortcutContext = { editableTarget: true }
    expect(resolveKey('5', typing)).toBeNull()
    expect(resolveKey('.', typing)).toBeNull()
    expect(resolveKey('Backspace', typing)).toBeNull()
  })

  it('never double-fires digits inside the keypad (its own handler owns those presses)', () => {
    const inKeypad: PosShortcutContext = { insideKeypad: true }
    expect(resolveKey('5', inKeypad)).toBeNull()
    expect(resolveKey('.', inKeypad)).toBeNull()
    expect(resolveKey('Backspace', inKeypad)).toBeNull()
    // Escape is the exception: the keypad delegates it to this resolver
    // so every clear-entry path deletes the entry the same way.
    expect(resolveKey('Escape', inKeypad)).toEqual({ kind: 'clearEntry' })
  })

  it('modified digit chords keep their browser/OS meaning', () => {
    expect(resolveKey('5', {}, { ctrlKey: true })).toBeNull()
    expect(resolveKey('5', {}, { metaKey: true })).toBeNull()
    expect(resolveKey('Backspace', {}, { ctrlKey: true })).toBeNull()
    expect(resolveKey('5', { modalOpen: true })).toBeNull()
  })
})

describe('0012 keyboard access: Escape clears the entry only where it is safe', () => {
  it('clears outside text fields and the keypad; native behaviour wins elsewhere', () => {
    expect(resolveKey('Escape')).toEqual({ kind: 'clearEntry' })
    expect(resolveKey('Escape', { editableTarget: true })).toBeNull()
    expect(resolveKey('Escape', { modalOpen: true })).toBeNull()
    expect(resolveKey('Escape', {}, { ctrlKey: true })).toBeNull()
    expect(resolveKey('Escape', {}, { altKey: true })).toBeNull()
    expect(resolveKey('Escape', {}, { repeat: true })).toBeNull()
  })
})

describe('0012 keyboard access: everything else is left alone', () => {
  it('Tab, Enter, Space and ordinary letters are never intercepted', () => {
    for (const key of ['Tab', 'Enter', ' ', 'ArrowDown', 'a', 'x', 'Delete', '%']) {
      expect(resolveKey(key)).toBeNull()
      expect(resolveKey(key, { editableTarget: true })).toBeNull()
    }
    // Shift+5 reports key '%' (already covered above), never '5'.
    expect(resolveKey('%', {}, { shiftKey: true })).toBeNull()
  })
})

describe('0012 keyboard access: target classification', () => {
  const fake = (init: Record<string, unknown>) => init

  it('recognises input/textarea/select and contentEditable targets', () => {
    expect(isEditableKeyboardTarget(fake({ tagName: 'INPUT' }))).toBe(true)
    expect(isEditableKeyboardTarget(fake({ tagName: 'textarea' }))).toBe(true)
    expect(isEditableKeyboardTarget(fake({ tagName: 'SELECT' }))).toBe(true)
    expect(isEditableKeyboardTarget(fake({ tagName: 'DIV', isContentEditable: true }))).toBe(true)
    expect(isEditableKeyboardTarget(fake({
      tagName: 'SPAN',
      closest: (selector: string) => (selector.includes('contenteditable') ? {} : null),
    }))).toBe(true)
  })

  it('treats buttons and non-element targets as non-editable', () => {
    expect(isEditableKeyboardTarget(fake({ tagName: 'BUTTON', closest: () => null }))).toBe(false)
    expect(isEditableKeyboardTarget(fake({ tagName: 'DIV', closest: () => null }))).toBe(false)
    expect(isEditableKeyboardTarget(null)).toBe(false)
    expect(isEditableKeyboardTarget(undefined)).toBe(false)
    expect(isEditableKeyboardTarget('INPUT')).toBe(false)
    expect(isEditableKeyboardTarget(fake({
      closest: () => { throw new Error('detached') },
    }))).toBe(false)
  })

  it('detects keypad origins via closest(.pos-keypad)', () => {
    expect(isPosKeypadTarget(fake({
      closest: (selector: string) => (selector === '.pos-keypad' ? {} : null),
    }))).toBe(true)
    expect(isPosKeypadTarget(fake({ closest: () => null }))).toBe(false)
    expect(isPosKeypadTarget(fake({ tagName: 'BUTTON' }))).toBe(false)
    expect(isPosKeypadTarget(null)).toBe(false)
  })
})

describe('0012 keyboard access: customer-results arrow navigation', () => {
  it('ArrowDown enters the list from the search input and clamps at the ends', () => {
    expect(posCustomerResultIndexAfterKey('ArrowDown', -1, 3)).toBe(0)
    expect(posCustomerResultIndexAfterKey('ArrowDown', 0, 3)).toBe(1)
    expect(posCustomerResultIndexAfterKey('ArrowDown', 2, 3)).toBe(2)
  })

  it('ArrowUp/Home/End move within the list only from inside it', () => {
    expect(posCustomerResultIndexAfterKey('ArrowUp', 2, 3)).toBe(1)
    expect(posCustomerResultIndexAfterKey('ArrowUp', 0, 3)).toBeNull()
    expect(posCustomerResultIndexAfterKey('ArrowUp', -1, 3)).toBeNull()
    expect(posCustomerResultIndexAfterKey('Home', 2, 3)).toBe(0)
    expect(posCustomerResultIndexAfterKey('End', 0, 3)).toBe(2)
    expect(posCustomerResultIndexAfterKey('Home', -1, 3)).toBeNull()
  })

  it('ignores other keys and empty lists', () => {
    expect(posCustomerResultIndexAfterKey('Enter', 0, 3)).toBeNull()
    expect(posCustomerResultIndexAfterKey('ArrowDown', -1, 0)).toBeNull()
    expect(posCustomerResultIndexAfterKey('ArrowDown', 9, 3)).toBe(2)
  })
})

describe('0012 keyboard access: workspace + page wiring', () => {
  const noop = () => undefined

  it('customer results stay native buttons (Tab-reachable, Enter/Space activatable)', () => {
    const markup = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(PosOrderWorkspace, {
        draft: emptyDraft(),
        setDraft: noop,
        field: { kind: 'amountPaid' as const },
        entry: {},
        focusField: noop,
        customerSearch: '0771234567',
        setCustomerSearch: noop,
        customers: [{ id: 'cust-1', name: 'Nimal Perera', phone: '0771234567' }],
        items: [],
        rates: [],
        quotations: [],
        bills: [],
        canManualPrice: true,
        catalogLoading: false,
        onAddItem: noop,
        onAddManualItem: noop,
        onCreateCustomer: noop,
        creatingCustomer: false,
        onLoadQuotation: noop,
        onLinkQuotation: noop,
        onProcessingChange: noop,
        onSaveWorkStatus: noop,
        workPending: false,
      })),
    )
    expect(markup).toContain('<button type="button" role="option"')
    expect(markup).toContain('Nimal Perera')
    expect(markup).toContain('Search customer by mobile number or name')
  })

  it('page resolves every shortcut through the shared boundary with modal/editable/keypad context', () => {
    const page = read('src/features/pos/pages/pos-page.tsx')
    expect(page).toContain('resolvePosShortcut(')
    expect(page).toContain('modalOpen: shortcutsOpen || heldOpen')
    expect(page).toContain('editableTarget: isEditableKeyboardTarget(event.target)')
    expect(page).toContain('insideKeypad: isPosKeypadTarget(event.target)')
    expect(page).toContain('handleKey(action.key)')
    // The old unconditional interception is gone.
    expect(page).not.toContain("event.key === 'F2'")
    expect(page).not.toContain("event.key === 'Escape'")
    // Discoverability: the shortcuts dialog lists every accelerator.
    expect(page).toContain("['F8', 'Hold the current cart']")
    expect(page).toContain("['Alt + 1/2/3', 'Switch New order / Attention board / Collections']")
  })

  it('workspace wires ArrowDown into the results and moves within them', () => {
    const workspace = read('src/features/pos/components/pos-order-workspace.tsx')
    expect(workspace).toContain('onCustomerSearchKeyDown')
    expect(workspace).toContain('onCustomerResultsKeyDown')
    expect(workspace).toContain('posCustomerResultIndexAfterKey')
    expect(workspace).toContain('onKeyDown={onCustomerResultsKeyDown}')
  })

  it('keypad keeps its own digit handler (the reason the resolver skips keypad origins)', () => {
    const keypad = read('src/features/pos/components/pos-keypad.tsx')
    expect(keypad).toContain('onKeyDown={handleKeyDown}')
    expect(keypad).toContain("onClick={() => onKey(key)}")
    // Escape is delegated to the global resolver, not mapped to Clear here.
    expect(keypad).not.toContain("event.key === 'Escape'")
  })

  it('README documents the shortcuts that actually resolve', () => {
    const readme = read('src/features/pos/README.md')
    expect(readme).toContain('`F8` — hold the current cart')
    expect(readme).toContain('`F4` — target the amount-paid field')
    expect(readme).not.toContain('`F2` — target the amount-paid field')
  })
})
