/** Print-only constants. Labels never inherit app/dark theme tokens. */
export const PRINT_INK = '#000000' as const;
export const PRINT_PAPER = '#ffffff' as const;
export const PRINT_ACCENT_RED = '#D3121A' as const;
export const PRINT_ACCENT_HEXES = [PRINT_ACCENT_RED, PRINT_INK, PRINT_PAPER] as const;
export const DEFAULT_ACCENT_HEX = PRINT_ACCENT_RED;
