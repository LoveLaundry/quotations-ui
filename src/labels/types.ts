export type LabelDesign = 'classic' | 'band' | 'minimal' | 'bar';
export type ColorMode = 'color' | 'mono';
export type EmblemKey = 'color' | 'black' | 'white';

export interface LabelSettings {
  design: LabelDesign;
  colorMode: ColorMode;
  widthMm: number;
  heightMm: number;
  dpi: number;
  quietModules: number;
  errorCorrection: 'M' | 'Q';
  brandName: string;
  accentHex: string;
  showLogo: boolean;
}

export const DEFAULT_LABEL_SETTINGS: LabelSettings = {
  design: 'classic',
  colorMode: 'mono',
  widthMm: 50,
  heightMm: 60,
  dpi: 203,
  quietModules: 4,
  errorCorrection: 'Q',
  brandName: 'LoveLaundry',
  accentHex: '#D3121A',
  showLogo: true,
};

export interface LabelItem {
  uid: string;
  payload?: string;
  /** Hotel / owner name printed under UID as well. */
  hotelName?: string;
}

export interface TextMeasurer {
  width(text: string, family: 'brand' | 'uid', sizeMm: number): number;
}

export class LabelFitError extends Error {
  constructor(message: string) { super(message); this.name = 'LabelFitError'; }
}

export function assertPrintableUid(uid: string): string {
  const v = uid.trim();
  if (!v || v.length > 32 || [...v].some((ch) => ch.charCodeAt(0) < 32)) throw new LabelFitError(`Invalid UID: "${uid}"`);
  return v;
}
