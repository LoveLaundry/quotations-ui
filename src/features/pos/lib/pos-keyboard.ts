/**
 * 0012 keyboard access (Laundry POS).
 *
 * Single decision boundary for every POS keyboard shortcut. The page used
 * to intercept F2/F4/F8/Escape/Ctrl+S/Alt+1-3 inline, unconditionally:
 *
 * - Escape (and every other shortcut) fired while a modal dialog was open,
 *   fighting the dialog's own Escape-to-close and acting on the order
 *   behind the modal;
 * - Escape fired while typing in a text field/select, swallowing the
 *   field's native cancel/close behaviour to clear a keypad entry the
 *   operator was not looking at;
 * - F2 was swallowed (`preventDefault`) in tabs where there is no product
 *   grid to focus;
 * - physical digits, `.` and Backspace only reached the keypad target
 *   while focus happened to be inside the keypad itself. After selecting
 *   a quantity/discount/amount field by keyboard (Tab + Enter/Space on
 *   the field button), focus stays on that button, so the operator had
 *   to tab all the way to the keypad before typing a number.
 *
 * `resolvePosShortcut` is pure and structural (no DOM types) so the whole
 * matrix is unit-testable: the page only supplies the key/modifiers and
 * three context flags. Rules, in precedence order:
 *
 * 1. A modal dialog is open (`modalOpen`) — no POS shortcut at all. The
 *    dialog owns the keyboard (Escape closes it, focus is trapped).
 * 2. `Ctrl/Cmd+S` saves from anywhere outside a modal, including text
 *    fields: this is the advertised save accelerator and must beat the
 *    browser's save-page dialog. Key-repeat is ignored.
 * 3. `F2` focuses the product grid, but only on the order tab where the
 *    grid exists; elsewhere it is not handled (and not swallowed).
 *    `F4` jumps to the amount-paid keypad field, `F8` holds the cart.
 *    These function-key accelerators stay available while typing, as a
 *    counter workflow requires (type a name, F4 to take payment).
 * 4. `Alt+1/2/3` switches POS tabs. `Ctrl`/`Meta` are never combined
 *    with it, so e.g. `Ctrl+Alt+1` keeps its OS/browser meaning.
 * 5. Physical keypad keys (`0-9`, `.`, `Backspace`) feed the currently
 *    targeted keypad field — but only when the operator is NOT typing in
 *    an editable element (digits/Backspace must keep editing that text)
 *    and NOT already inside the keypad (the keypad's own handler owns
 *    those presses; handling them again here would append every digit
 *    twice). `Backspace` maps to the keypad's `⌫` key, as before.
 * 6. `Escape` clears the current keypad entry — only outside editable
 *    elements (native cancel/close wins there). This also applies
 *    inside the keypad: the keypad no longer maps Escape itself, so
 *    there is a single clear path (entry deleted, not merely emptied).
 *
 * Everything else returns `null`: the page must not `preventDefault` and
 * the key keeps its native/browser behaviour.
 */
export interface PosShortcutEventLike {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  repeat?: boolean
}

export interface PosShortcutContext {
  /** A modal dialog (shortcuts / held carts) is open. */
  modalOpen?: boolean
  /** Focus is in an input, textarea, select or contentEditable element. */
  editableTarget?: boolean
  /** Focus is already inside the on-screen keypad. */
  insideKeypad?: boolean
  /** Active POS tab; F2 only applies to the order tab. */
  tab?: 'order' | 'attention' | 'collection' | 'summary'
}

export type PosShortcutAction =
  | { kind: 'save' }
  | { kind: 'focusProductGrid' }
  | { kind: 'focusAmountPaid' }
  | { kind: 'holdCart' }
  | { kind: 'clearEntry' }
  | { kind: 'switchTab'; tab: 'order' | 'attention' | 'collection' | 'summary' }
  | { kind: 'keypadKey'; key: string }

const TAB_BY_ALT_KEY: Record<string, 'order' | 'attention' | 'collection' | 'summary'> = {
  '1': 'order',
  '2': 'attention',
  '3': 'collection',
  '4': 'summary',
}

/** True when a keydown originated in a text-entry element. Structural so
 *  it can be unit-tested with plain fakes; works with real DOM targets,
 *  including elements nested inside a contentEditable region. */
export function isEditableKeyboardTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const node = target as {
    tagName?: unknown
    isContentEditable?: unknown
    closest?: unknown
  }
  if (node.isContentEditable === true) return true
  if (typeof node.tagName === 'string') {
    const tag = node.tagName.toUpperCase()
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  }
  if (typeof node.closest === 'function') {
    try {
      const closest = node.closest as (selector: string) => unknown
      if (closest('[contenteditable="true"]') != null) return true
      if (closest('[contenteditable=""]') != null) return true
    } catch {
      return false
    }
  }
  return false
}

/** True when a keydown originated from a control inside the on-screen
 *  POS keypad, whose own keydown handler already routes the key. */
export function isPosKeypadTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const node = target as { closest?: unknown }
  if (typeof node.closest !== 'function') return false
  try {
    return (node.closest as (selector: string) => unknown)('.pos-keypad') != null
  } catch {
    return false
  }
}

export function resolvePosShortcut(
  event: PosShortcutEventLike,
  context: PosShortcutContext = {},
): PosShortcutAction | null {
  if (context.modalOpen) return null
  const { key } = event
  const modified = Boolean(event.ctrlKey || event.metaKey)

  // 2. Save accelerator — available everywhere outside a modal.
  if (modified && !event.altKey && key.toLowerCase() === 's') {
    return event.repeat ? null : { kind: 'save' }
  }

  // 3. Function-key accelerators.
  if (key === 'F2') {
    if (event.repeat || modified || event.altKey) return null
    return context.tab === 'order' ? { kind: 'focusProductGrid' } : null
  }
  if (key === 'F4') {
    if (event.repeat || modified || event.altKey) return null
    return { kind: 'focusAmountPaid' }
  }
  if (key === 'F8') {
    if (event.repeat || modified || event.altKey) return null
    return { kind: 'holdCart' }
  }

  // 4. Alt+1/2/3 tab switching (never with Ctrl/Meta).
  if (event.altKey && !modified) {
    const tab = TAB_BY_ALT_KEY[key]
    if (tab) return event.repeat ? null : { kind: 'switchTab', tab }
  }
  if (modified || event.altKey) return null

  // From here on a modifier would change the key's meaning entirely.
  if (context.editableTarget) return null

  // 6. Escape clears the keypad entry outside text fields. Inside the
  //    keypad the global handler owns Escape (see rule 6 above); only
  //    digit/decimal/Backspace presses are delegated to the keypad.
  if (key === 'Escape') {
    if (event.repeat) return null
    return { kind: 'clearEntry' }
  }

  // 5. Physical digits / decimal / Backspace drive the keypad target,
  //    unless the keypad's own handler already owns this press.
  if (context.insideKeypad) return null
  if (/^\d$/.test(key) || key === '.') return { kind: 'keypadKey', key }
  if (key === 'Backspace') return { kind: 'keypadKey', key: '⌫' }
  return null
}

/**
 * Customer-results arrow navigation (listbox pattern). The results are
 * native buttons, so Tab + Enter/Space already selects one; this gives
 * the conventional ArrowDown/ArrowUp/Home/End movement within the list
 * and from the search input into it. `currentIndex` is the focused
 * result's index, or -1 when focus is in the search input (ArrowDown
 * then enters the list at the first result; ArrowUp does not move).
 * Returns the index to focus, or null when the key is not a navigation
 * key or there is nothing to move to.
 */
export function posCustomerResultIndexAfterKey(
  key: string,
  currentIndex: number,
  count: number,
): number | null {
  if (count <= 0) return null
  const current = Math.max(-1, Math.min(currentIndex, count - 1))
  switch (key) {
    case 'ArrowDown':
      return current < 0 ? 0 : Math.min(count - 1, current + 1)
    case 'ArrowUp':
      return current <= 0 ? null : current - 1
    case 'Home':
      return current < 0 ? null : 0
    case 'End':
      return current < 0 ? null : count - 1
    default:
      return null
  }
}
