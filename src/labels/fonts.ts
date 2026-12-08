import type { TextMeasurer } from './types';

export async function ensureLabelFonts(): Promise<void> {
  // Required source: Poppins Bold woff2 + licence; DejaVu Sans Mono Bold woff2 + licence.
  // No network fonts. Fail loudly if not bundled + registered. No fallback substitution.
  await Promise.all([
    document.fonts.load('700 16px LoveLaundryBrand'),
    document.fonts.load('700 16px LoveLaundryMono'),
  ]);
  await document.fonts.ready;
  const missing = ['700 16px LoveLaundryBrand', '700 16px LoveLaundryMono'].filter((spec) => !document.fonts.check(spec));
  if (missing.length) throw new Error(`Required label fonts failed to load: ${missing.join(', ')}`);
}

export function canvasMeasurer(): TextMeasurer {
  const ctx = document.createElement('canvas').getContext('2d')!;
  return {
    width(text, family, sizeMm) {
      const px = 100;
      ctx.font = family === 'brand'
        ? `700 ${px}px LoveLaundryBrand, Poppins, Arial, sans-serif`
        : `700 ${px}px LoveLaundryMono, "DejaVu Sans Mono", Consolas, monospace`;
      return (ctx.measureText(text).width / px) * sizeMm;
    },
  };
}

export const approxMeasurer: TextMeasurer = {
  width: (t, fam, size) => t.length * (fam === 'brand' ? 0.56 : 0.602) * size,
};
