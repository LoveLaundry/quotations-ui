import type { ColorMode } from './types';

export const PRINTER_PROFILES = {
  thermal203: { label: 'Thermal 203 dpi (black only)', dpi: 203, colorMode: 'mono' as ColorMode },
  thermal300: { label: 'Thermal 300 dpi (black only)', dpi: 300, colorMode: 'mono' as ColorMode },
  laser300: { label: 'Laser / inkjet 300 dpi (colour)', dpi: 300, colorMode: 'color' as ColorMode },
};

export const SIZE_PRESETS = [
  { label: '50 x 60 mm (default)', widthMm: 50, heightMm: 60 },
  { label: '40 x 50 mm', widthMm: 40, heightMm: 50 },
  { label: '50 x 50 mm', widthMm: 50, heightMm: 50 },
  { label: '58 x 70 mm', widthMm: 58, heightMm: 70 },
];
