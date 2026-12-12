import type { KeyboardEvent } from 'react'

interface PosKeypadProps {
 onKey: (key: string) => void
}

const KEYS: Array<{ key: string; label: string; span?: boolean; tone?: 'muted' | 'danger' }> = [
 { key: '7', label: '7' },
 { key: '8', label: '8' },
 { key: '9', label: '9' },
 { key: '⌫', label: '⌫', tone: 'muted' },
 { key: '4', label: '4' },
 { key: '5', label: '5' },
 { key: '6', label: '6' },
 { key: 'C', label: 'C', tone: 'danger' },
 { key: '1', label: '1' },
 { key: '2', label: '2' },
 { key: '3', label: '3' },
 { key: '.', label: '.' },
 { key: '00', label: '00', span: true },
 { key: '0', label: '0', span: true },
]

export function PosKeypad({ onKey }: PosKeypadProps) {
 const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
 // Physical digits/./Backspace typed while a keypad button has focus
 // feed the targeted field. Escape is deliberately NOT handled here:
 // the POS page's global resolver (lib/pos-keyboard.ts) owns it, so
 // there is one clear-entry path. The resolver skips digit keys that
 // originate here, preventing double-append.
 if (/^\d$/.test(event.key) || event.key === '.' || event.key === 'Backspace') {
 event.preventDefault()
 }
 if (/^\d$/.test(event.key)) onKey(event.key)
 else if (event.key === '.') onKey('.')
 else if (event.key === 'Backspace') onKey('⌫')
 }

 return (
 <div
 className="pos-keypad"
 role="group"
 aria-label="Calculator keypad"
 onKeyDown={handleKeyDown}
 >
 {KEYS.map(({ key, label, span, tone }) => (
 <button
 key={key}
 type="button"
 className={`pos-key ${span ? 'pos-key--wide' : ''} ${tone ? `pos-key--${tone}` : ''}`}
 onClick={() => onKey(key)}
 aria-label={
 key === '⌫' ? 'Backspace' :
 key === 'C' ? 'Clear entry' :
 key === '.' ? 'Decimal point' :
 key === '00' ? 'Double zero' :
 label
 }
 >
 {label}
 </button>
 ))}
 </div>
 )
}
